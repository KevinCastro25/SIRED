-- ==============================================================================
-- SIRED - SCRIPT SQL CONSOLIDADO E IDEMPOTENTE (SUPABASE / POSTGRESQL)
-- Ejecuta este archivo completo en el SQL Editor de tu nuevo proyecto Supabase.
-- ==============================================================================

-- 1. Extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist"; -- Requerido para evitar solapamientos de horarios

-- 2. Tipos Enums
DO $$ BEGIN
    CREATE TYPE tipo_deporte AS ENUM ('futbol_5', 'futbol_8', 'futbol_11', 'padel', 'tenis', 'voley');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE estado_reserva AS ENUM ('pendiente_pago', 'confirmada', 'cancelada', 'completada', 'bloqueada');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE estado_pago AS ENUM ('pendiente', 'aprobado', 'rechazado');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE metodo_pago AS ENUM ('nequi', 'daviplata', 'transferencia_bancaria', 'efectivo');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Tabla: Complejos Deportivos / Negocios (Multi-tenant)
CREATE TABLE IF NOT EXISTS complejos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(100) UNIQUE,
    tipo_negocio VARCHAR(50) DEFAULT 'deportes',
    nombre VARCHAR(150) NOT NULL,
    direccion VARCHAR(255),
    ciudad VARCHAR(100) DEFAULT 'Bogotá',
    telefono_whatsapp VARCHAR(25) NOT NULL,
    whatsapp_phone_number_id VARCHAR(100),
    whatsapp_token TEXT,
    hora_apertura TIME NOT NULL DEFAULT '06:00:00',
    hora_cierre TIME NOT NULL DEFAULT '23:00:00',
    duracion_turno_minutos INTEGER NOT NULL DEFAULT 60,
    nequi_numero VARCHAR(30),
    daviplata_numero VARCHAR(30),
    titular_cuenta VARCHAR(150) DEFAULT 'Administrador',
    porcentaje_anticipo_minimo NUMERIC(5, 2) DEFAULT 50.00,
    informacion_faq TEXT,
    telefono_admin VARCHAR(25),
    creado_en TIMESTAMPTZ DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Columnas adicionales por si la tabla ya existía sin ellas
ALTER TABLE complejos
ADD COLUMN IF NOT EXISTS slug VARCHAR(100) UNIQUE,
ADD COLUMN IF NOT EXISTS tipo_negocio VARCHAR(50) DEFAULT 'deportes',
ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(100),
ADD COLUMN IF NOT EXISTS whatsapp_token TEXT,
ADD COLUMN IF NOT EXISTS titular_cuenta VARCHAR(150) DEFAULT 'Administrador',
ADD COLUMN IF NOT EXISTS informacion_faq TEXT,
ADD COLUMN IF NOT EXISTS telefono_admin VARCHAR(25);

-- 4. Tabla: Canchas / Escenarios / Recursos
CREATE TABLE IF NOT EXISTS canchas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complejo_id UUID NOT NULL REFERENCES complejos(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL,
    deporte tipo_deporte NOT NULL DEFAULT 'futbol_5',
    precio_estandar NUMERIC(10, 2) NOT NULL DEFAULT 80000.00,
    precio_pico NUMERIC(10, 2) NOT NULL DEFAULT 110000.00,
    activa BOOLEAN NOT NULL DEFAULT true,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Tabla: Clientes / Usuarios de WhatsApp
CREATE TABLE IF NOT EXISTS clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    telefono_wa VARCHAR(25) UNIQUE NOT NULL,
    nombre VARCHAR(120),
    email VARCHAR(120),
    bloqueado BOOLEAN DEFAULT false,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Tabla: Reservas
CREATE TABLE IF NOT EXISTS reservas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cancha_id UUID NOT NULL REFERENCES canchas(id) ON DELETE RESTRICT,
    cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
    fecha_inicio TIMESTAMPTZ NOT NULL,
    fecha_fin TIMESTAMPTZ NOT NULL,
    estado estado_reserva NOT NULL DEFAULT 'pendiente_pago',
    valor_total NUMERIC(10, 2) NOT NULL,
    valor_anticipo_requerido NUMERIC(10, 2) NOT NULL,
    notas TEXT,
    expiracion_reserva TIMESTAMPTZ,
    recordatorio_enviado BOOLEAN DEFAULT false,
    creado_en TIMESTAMPTZ DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT chk_rango_fechas CHECK (fecha_fin > fecha_inicio),

    CONSTRAINT no_doble_reserva EXCLUDE USING gist (
        cancha_id WITH =,
        tstzrange(fecha_inicio, fecha_fin) WITH &&
    ) WHERE (estado IN ('pendiente_pago', 'confirmada', 'bloqueada'))
);

-- 7. Tabla: Pagos y Comprobantes de Anticipo
CREATE TABLE IF NOT EXISTS pagos_anticipos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reserva_id UUID NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
    metodo metodo_pago NOT NULL DEFAULT 'nequi',
    monto NUMERIC(10, 2) NOT NULL,
    referencia_transaccion VARCHAR(100),
    comprobante_url TEXT,
    estado estado_pago NOT NULL DEFAULT 'pendiente',
    notas_admin TEXT,
    revisado_por VARCHAR(100),
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Tabla: Bloqueos de Horario
CREATE TABLE IF NOT EXISTS bloqueos_horario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cancha_id UUID NOT NULL REFERENCES canchas(id) ON DELETE CASCADE,
    fecha_inicio TIMESTAMPTZ NOT NULL,
    fecha_fin TIMESTAMPTZ NOT NULL,
    motivo VARCHAR(255) NOT NULL,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Tabla: Perfiles de Usuario (Autenticación y RBAC)
CREATE TABLE IF NOT EXISTS perfiles_usuario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    rol VARCHAR(50) NOT NULL DEFAULT 'admin_complejo',
    complejo_id UUID REFERENCES complejos(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE perfiles_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura de perfiles" ON perfiles_usuario;
CREATE POLICY "Permitir lectura de perfiles"
ON perfiles_usuario FOR SELECT
USING (true);

-- ==============================================================================
-- TRIGGERS Y FUNCIONES DE APOYO
-- ==============================================================================

CREATE OR REPLACE FUNCTION actualizar_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.actualizado_en = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_actualizar_complejos ON complejos;
CREATE TRIGGER trg_actualizar_complejos
BEFORE UPDATE ON complejos
FOR EACH ROW EXECUTE FUNCTION actualizar_timestamp();

DROP TRIGGER IF EXISTS trg_actualizar_reservas ON reservas;
CREATE TRIGGER trg_actualizar_reservas
BEFORE UPDATE ON reservas
FOR EACH ROW EXECUTE FUNCTION actualizar_timestamp();

CREATE OR REPLACE FUNCTION obtener_horarios_disponibles(
    p_cancha_id UUID,
    p_fecha DATE
)
RETURNS TABLE (
    hora_inicio TIME,
    hora_fin TIME,
    disponible BOOLEAN,
    precio NUMERIC
) AS $$
DECLARE
    v_apertura TIME;
    v_cierre TIME;
    v_duracion INT;
    v_precio_estandar NUMERIC;
    v_precio_pico NUMERIC;
    v_actual_inicio TIMESTAMPTZ;
    v_actual_fin TIMESTAMPTZ;
BEGIN
    SELECT c.hora_apertura, c.hora_cierre, c.duracion_turno_minutos, ca.precio_estandar, ca.precio_pico
    INTO v_apertura, v_cierre, v_duracion, v_precio_estandar, v_precio_pico
    FROM canchas ca
    JOIN complejos c ON c.id = ca.complejo_id
    WHERE ca.id = p_cancha_id;

    v_actual_inicio := p_fecha + v_apertura;

    WHILE (v_actual_inicio::time < v_cierre) LOOP
        v_actual_fin := v_actual_inicio + (v_duracion || ' minutes')::interval;

        hora_inicio := v_actual_inicio::time;
        hora_fin := v_actual_fin::time;

        IF hora_inicio >= '18:00:00'::time THEN
            precio := v_precio_pico;
        ELSE
            precio := v_precio_estandar;
        END IF;

        IF EXISTS (
            SELECT 1 FROM reservas r
            WHERE r.cancha_id = p_cancha_id
              AND r.estado IN ('pendiente_pago', 'confirmada', 'bloqueada')
              AND (r.fecha_inicio, r.fecha_fin) OVERLAPS (v_actual_inicio, v_actual_fin)
        ) OR EXISTS (
            SELECT 1 FROM bloqueos_horario b
            WHERE b.cancha_id = p_cancha_id
              AND (b.fecha_inicio, b.fecha_fin) OVERLAPS (v_actual_inicio, v_actual_fin)
        ) THEN
            disponible := false;
        ELSE
            disponible := true;
        END IF;

        RETURN NEXT;
        v_actual_inicio := v_actual_fin;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ==============================================================================
-- SUPABASE REALTIME
-- ==============================================================================
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE reservas;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE pagos_anticipos;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE canchas;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- ==============================================================================
-- DATOS SEMILLA DE PRUEBA (MULTI-EMPRESA & FAQ)
-- ==============================================================================
INSERT INTO complejos (
    id, slug, tipo_negocio, nombre, direccion, ciudad, telefono_whatsapp,
    whatsapp_phone_number_id, hora_apertura, hora_cierre, duracion_turno_minutos,
    nequi_numero, daviplata_numero, titular_cuenta, informacion_faq, telefono_admin
) VALUES (
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    'el-diamante',
    'deportes',
    'Club Deportivo El Diamante',
    'Calle 127 # 45-20',
    'Bogotá',
    '+573001234567',
    '1233193979887782',
    '07:00:00',
    '23:00:00',
    60,
    '3001234567',
    '3001234567',
    'Carlos Pérez',
    'UBICACIÓN: Calle 127 # 45-20, Bogotá.
PARQUEADERO: Parqueadero privado gratuito vigilado para 25 autos y motos.
CALZADO: Para canchas sintéticas solo se permite torretín (suela de goma). Prohibido taches de aluminio. En tenis se exige calzado de suela plana para polvo de ladrillo.
SERVICIOS: Alquiler de petos ($5.000), balones oficiales, venta de bebidas hidratantes, snacks y duchas con agua caliente.
TORNEOS Y CLASES: Torneos empresariales los fines de semana y escuela de fútbol infantil.',
    '3001234567'
) ON CONFLICT (id) DO UPDATE SET
    slug = EXCLUDED.slug,
    tipo_negocio = COALESCE(complejos.tipo_negocio, 'deportes'),
    informacion_faq = COALESCE(complejos.informacion_faq, EXCLUDED.informacion_faq),
    telefono_admin = COALESCE(complejos.telefono_admin, EXCLUDED.telefono_admin);

INSERT INTO complejos (
    id, slug, tipo_negocio, nombre, direccion, ciudad, telefono_whatsapp,
    whatsapp_phone_number_id, hora_apertura, hora_cierre, duracion_turno_minutos,
    nequi_numero, daviplata_numero, titular_cuenta, informacion_faq, telefono_admin
) VALUES (
    'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e',
    'padel-club-127',
    'deportes',
    'Pádel Club 127 (Empresa B)',
    'Av. Pepe Sierra # 15-40',
    'Bogotá',
    '+573109998877',
    '9876543210',
    '06:00:00',
    '23:00:00',
    60,
    '3109998877',
    '3109998877',
    'Club Pádel S.A.S',
    'UBICACIÓN: Av. Pepe Sierra # 15-40, Bogotá.
PARQUEADERO: Bahía privada y servicio de valet parking.
CALZADO: Zapatillas reglamentarias para pádel con suela espiga (clay) o suela omni.
SERVICIOS: Alquiler de palas de pádel profesionales ($15.000 por pala), venta de tubos de pelotas Bullpadel, cafetería bar con cerveza artesanal y café gourmet, lockers y vestieres de lujo.
CLASES: Clases particulares de pádel con entrenadores certificados.',
    '3109998877'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO canchas (id, complejo_id, nombre, deporte, precio_estandar, precio_pico, activa)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d', 'Cancha 1 - Fútbol 5 (Sintética)', 'futbol_5', 80000, 110000, true),
    ('22222222-2222-2222-2222-222222222222', 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d', 'Cancha 2 - Pádel Cristal Pro', 'padel', 90000, 130000, true),
    ('33333333-3333-3333-3333-333333333333', 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d', 'Cancha 3 - Tenis Polvo de Ladrillo', 'tenis', 70000, 95000, true),
    ('44444444-4444-4444-4444-444444444444', 'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e', 'Pádel Panorámica A', 'padel', 110000, 140000, true),
    ('55555555-5555-5555-5555-555555555555', 'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e', 'Pádel Panorámica B', 'padel', 110000, 140000, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO perfiles_usuario (email, nombre, rol, complejo_id)
VALUES
    ('superadmin@sired.com', 'Kevin Castro (SuperAdmin SIRED)', 'superadmin', NULL),
    ('admin@eldiamante.com', 'Carlos Pérez (Gerente El Diamante)', 'admin_complejo', 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d'),
    ('gerencia@padel127.com', 'Valentina Ruiz (Directora Pádel 127)', 'admin_complejo', 'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e')
ON CONFLICT (email) DO UPDATE
SET rol = EXCLUDED.rol, complejo_id = EXCLUDED.complejo_id;

-- ==============================================================================
-- PERMISOS PARA API REST / REALTIME (SUPABASE)
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

