
<?php

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ==========================================
// CONEXION A LA BASE DE DATOS
// ==========================================

function conectar() {
    $host = "localhost";
    $bd = "facturas";
    $usuario = "root";
    $password = "";

    return new PDO(
        "mysql:host=$host;dbname=$bd;charset=utf8mb4",
        $usuario,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]
    );
}

// ==========================================
// LISTAR EMPRESAS
// ==========================================

function listarEmpresas($conexion) {
    $sql = "SELECT * FROM empresas";
    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// LISTAR CLIENTES
// ==========================================

function listarClientes($conexion) {
    $sql = "SELECT * FROM clientes";
    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// BUSCAR CLIENTE POR ID
// ==========================================

function obtenerCliente($conexion, $id) {
    $sql = "SELECT * FROM clientes
            WHERE id_cliente = :id";

    $consulta = $conexion->prepare($sql);
    $consulta->execute(["id" => $id]);

    return $consulta->fetch();
}

// ==========================================
// LISTAR PRODUCTOS
// ==========================================

function listarProductos($conexion) {
    $sql = "SELECT p.*, i.porcentaje AS iva
            FROM productos p
            INNER JOIN impuestos i
            ON p.id_impuesto = i.id_impuesto";

    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// BUSCAR PRODUCTO POR ID
// ==========================================

function obtenerProducto($conexion, $id) {
    $sql = "SELECT * FROM productos
            WHERE id_producto = :id";

    $consulta = $conexion->prepare($sql);
    $consulta->execute(["id" => $id]);

    return $consulta->fetch();
}

// ==========================================
// LISTAR IMPUESTOS
// ==========================================

function listarImpuestos($conexion) {
    $sql = "SELECT * FROM impuestos";
    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// LISTAR FORMAS DE PAGO
// ==========================================

function listarFormasPago($conexion) {
    $sql = "SELECT * FROM formas_pago";
    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// LISTAR TODAS LAS FACTURAS
// ==========================================

function listarFacturas($conexion) {

    $sql = "SELECT 
                f.id_factura,
                CONCAT(
                    f.establecimiento, '-',
                    f.punto_emision, '-',
                    f.secuencial
                ) AS numero_factura,
                f.fecha_emision,
                c.identificacion,
                c.razon_social AS cliente,
                f.subtotal,
                f.descuento,
                f.iva,
                f.total,
                f.estado
            FROM facturas f
            INNER JOIN clientes c
                ON f.id_cliente = c.id_cliente
            ORDER BY f.fecha_emision DESC,
                     f.id_factura DESC";

    return $conexion->query($sql)->fetchAll();
}

// ==========================================
// LISTAR DETALLES DE FACTURAS
// ==========================================

function listarDetalles($conexion, $id = null) {

    if ($id === null) {
        $sql = "SELECT * FROM detalle_factura";
        return $conexion->query($sql)->fetchAll();
    }

    $sql = "SELECT *
            FROM detalle_factura
            WHERE id_factura = :id";

    $consulta = $conexion->prepare($sql);
    $consulta->execute(["id" => $id]);

    return $consulta->fetchAll();
}

// ==========================================
// LISTAR PAGOS
// ==========================================

function listarPagos($conexion, $id = null) {

    $sql = "SELECT p.*,
                   fp.descripcion AS forma_pago
            FROM pagos p
            INNER JOIN formas_pago fp
                ON p.codigo_forma_pago = fp.codigo";

    if ($id === null) {
        return $conexion->query($sql)->fetchAll();
    }

    $sql .= " WHERE p.id_factura = :id";

    $consulta = $conexion->prepare($sql);
    $consulta->execute(["id" => $id]);

    return $consulta->fetchAll();
}

// ==========================================
// OBTENER UNA FACTURA COMPLETA
// ==========================================

function obtenerFactura($conexion, $id) {

    $sql = "SELECT 
                f.*,
                c.razon_social AS cliente,
                c.identificacion,
                c.direccion AS direccion_cliente,
                c.telefono AS telefono_cliente,
                c.correo AS correo_cliente,
                e.ruc,
                e.razon_social AS empresa,
                e.nombre_comercial,
                e.direccion_matriz,
                CONCAT(
                    f.establecimiento, '-',
                    f.punto_emision, '-',
                    f.secuencial
                ) AS numero_factura
            FROM facturas f
            INNER JOIN clientes c
                ON f.id_cliente = c.id_cliente
            INNER JOIN empresas e
                ON f.id_empresa = e.id_empresa
            WHERE f.id_factura = :id";

    $consulta = $conexion->prepare($sql);
    $consulta->execute(["id" => $id]);

    $factura = $consulta->fetch();

    if (!$factura) {
        return false;
    }

    $factura["detalles"] = listarDetalles($conexion, $id);
    $factura["pagos"] = listarPagos($conexion, $id);

    return $factura;
}

// ==========================================
// RESPUESTA JSON
// ==========================================

function responder($datos, $codigo = 200) {
    
    http_response_code($codigo);

    echo json_encode(
        $datos,
        JSON_UNESCAPED_UNICODE |
        JSON_PRETTY_PRINT
    );

    exit;
}

// ==========================================
// VALIDAR ID
// ==========================================

function validarId($id) {

    $valor = filter_var(
        $id,
        FILTER_VALIDATE_INT,
        ["options" => ["min_range" => 1]]
    );

    if ($valor === false) {
        responder([
            "error" => "Debe proporcionar un ID valido"
        ], 400);
    }

    return $valor;
}

// ==========================================
// CONTROLADOR PRINCIPAL DE LA API
// ==========================================

function iniciarAPI() {

    try {

        if ($_SERVER["REQUEST_METHOD"] !== "GET") {
            responder([
                "error" => "Metodo no permitido"
            ], 405);
        }

        $conexion = conectar();

        $accion = $_GET["accion"] ?? "";
        $id = $_GET["id"] ?? null;
        $idFactura = $_GET["id_factura"] ?? null;

        // Compatibilidad con los endpoints anteriores
        if ($accion === "" && isset($_GET["tabla"])) {

            $acciones = [
                "empresas" => "listarEmpresas",
                "clientes" => "listarClientes",
                "productos" => "listarProductos",
                "impuestos" => "listarImpuestos",
                "formas_pago" => "listarFormasPago",
                "facturas" => "listarFacturas",
                "detalle_factura" => "listarDetalles",
                "pagos" => "listarPagos"
            ];

            $accion = $acciones[$_GET["tabla"]] ?? "";

            if ($id !== null) {
                switch ($accion) {
                    case "listarClientes":
                        $accion = "obtenerCliente";
                        break;

                    case "listarProductos":
                        $accion = "obtenerProducto";
                        break;

                    case "listarFacturas":
                        $accion = "obtenerFactura";
                        break;
                }
            }
        }

        switch ($accion) {

            case "listarEmpresas":
                $datos = listarEmpresas($conexion);
                break;

            case "listarClientes":
                $datos = listarClientes($conexion);
                break;

            case "obtenerCliente":
                $datos = obtenerCliente(
                    $conexion,
                    validarId($id)
                );
                break;

            case "listarProductos":
                $datos = listarProductos($conexion);
                break;

            case "obtenerProducto":
                $datos = obtenerProducto(
                    $conexion,
                    validarId($id)
                );
                break;

            case "listarImpuestos":
                $datos = listarImpuestos($conexion);
                break;

            case "listarFormasPago":
                $datos = listarFormasPago($conexion);
                break;

            case "listarFacturas":
               
                $datos = listarFacturas($conexion);

                break;

            case "obtenerFactura":
                $datos = obtenerFactura(
                    $conexion,
                    validarId($id)
                );
                break;

            case "listarDetalles":
                $datos = listarDetalles(
                    $conexion,
                    $idFactura !== null
                        ? validarId($idFactura)
                        : null
                );
                break;

            case "listarPagos":
                $datos = listarPagos(
                    $conexion,
                    $idFactura !== null
                        ? validarId($idFactura)
                        : null
                );
                break;

            default:
                responder([
                    "mensaje" => "API de Facturacion Ecuador",
                    "acciones" => [
                        "listarEmpresas",
                        "listarClientes",
                        "obtenerCliente",
                        "listarProductos",
                        "obtenerProducto",
                        "listarImpuestos",
                        "listarFormasPago",
                        "listarFacturas",
                        "obtenerFactura",
                        "listarDetalles",
                        "listarPagos"
                    ]
                ], $accion === "" ? 200 : 404);
        }

        if ($datos === false) {
            responder([
                "error" => "Registro no encontrado"
            ], 404);
        }

        responder($datos);

    } catch (Throwable $e) {

        error_log($e->getMessage());

        responder([
            "error" => $e->getMessage()
        ], 500);
    }
}

// ==========================================
// EJECUTAR API
// ==========================================

iniciarAPI();

?>
