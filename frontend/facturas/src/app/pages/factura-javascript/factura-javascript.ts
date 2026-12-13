import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import jsPDF from 'jspdf';
import { Facturas as ServicioFacturas } from '../../services/facturas';
import { Empresa } from '../../interfaces/empresa';
import { FacturaCompleta } from '../../interfaces/factura-completa';
import { DetalleFactura } from '../../interfaces/detalle-factura';
import { Pago } from '../../interfaces/pago';

// ==========================================
// Estructuras de datos (JavaScript)
// ==========================================

interface LineaFactura {
  codigo: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  subtotal: number;
}

interface TotalFactura {
  etiqueta: string;
  valor: number;
}

interface DatosFactura {
  nombreComercial: string;
  razonSocial: string;
  direccion: string;
  ciudad: string;
  telefono: string;
  obligadoContabilidad: string;
  ruc: string;
  numero: string;
  emision: string;
  ambiente: string;
  tipoEmision: string;
  estado: string;
  cliente: string;
  identificacion: string;
  direccionCliente: string;
  telefonoCliente: string;
  correoCliente: string;
  detalles: LineaFactura[];
  totales: TotalFactura[];
  total: number;
  formaPago: string;
  valorPago: number;
  plazoPago: string;
}

interface Columna {
  titulo: string;
  ancho: number;
  alinear?: 'left' | 'center' | 'right';
}

type Color = [number, number, number];

@Component({
  imports: [CommonModule],
  selector: 'app-factura-javascript',
  styleUrl: './factura-javascript.css',
  templateUrl: './factura-javascript.html',
})
export class FacturaJavascript implements OnInit {

  constructor(
    private readonly facService: ServicioFacturas,
    private readonly cdr: ChangeDetectorRef
  ) {}

  // ---------- Listado de facturas (desde la base de datos) ----------
  facturas: any[] = [];
  empresas: Empresa[] = [];

  // ---------- Factura seleccionada con "Ver" ----------
  vista: DatosFactura | null = null;
  idSeleccionada: number | null = null;
  cargando = false;

  ngOnInit(): void {
    this.facService.listarFacturas().subscribe({
      next: lista => {
        this.facturas = lista;
        this.cdr.detectChanges();
      },
      error: () => {
        alert('No se logró cargar el listado de facturas');
      }
    });

    this.facService.listarEmpresas().subscribe({
      next: datos => {
        this.empresas = datos;
        this.cdr.detectChanges();
      }
    });
  }

  // ==========================================
  // Ver una factura del listado
  // ==========================================

  verFactura(id: number): void {

    this.cargando = true;
    this.vista = null;
    this.idSeleccionada = id;

    this.facService.obtenerFactura(id).subscribe({
      next: (f: FacturaCompleta) => {
        const empresa = this.empresas.find(e => e.id_empresa == f.id_empresa);
        this.vista = this.datosDesdeAPI(f, empresa);
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.cdr.detectChanges();
        alert('No se logró cargar la factura');
      }
    });
  }

  cerrar(): void {
    this.vista = null;
    this.idSeleccionada = null;
  }

  // ==========================================
  // Descargar la factura visible (JavaScript)
  // ==========================================

  descargarPDF(): void {
    if (this.vista) {
      this.generarPDF(this.vista);
    }
  }

  // ==========================================
  // Utilidades
  // ==========================================

  dinero(valor: number): string {
    return '$' + valor.toFixed(2);
  }

  fecha(valor: string): string {
    const [a, m, d] = valor.substring(0, 10).split('-');
    return `${d}/${m}/${a}`;
  }

  // ==========================================
  // Convertir la factura de la API a JavaScript
  // ==========================================

  private datosDesdeAPI(f: FacturaCompleta, empresa?: Empresa): DatosFactura {

    const pct = Number(f.detalles.find(d => Number(d.porcentaje_iva) > 0)?.porcentaje_iva ?? 0);
    const pago: Pago | undefined = f.pagos[0];

    return {
      nombreComercial: f.nombre_comercial,
      razonSocial: f.empresa,
      direccion: f.direccion_matriz,
      ciudad: '',
      telefono: empresa?.telefono ?? '',
      obligadoContabilidad: empresa?.obligado_contabilidad ?? 'NO',
      ruc: f.ruc,
      numero: f.numero_factura,
      emision: this.fecha(f.fecha_emision),
      ambiente: empresa?.ambiente === '2' ? 'PRODUCCIÓN' : 'PRUEBAS',
      tipoEmision: 'NORMAL',
      estado: f.estado,
      cliente: f.cliente,
      identificacion: f.identificacion,
      direccionCliente: f.direccion_cliente,
      telefonoCliente: f.telefono_cliente,
      correoCliente: f.correo_cliente,
      detalles: f.detalles.map((d: DetalleFactura) => ({
        codigo: 'P' + String(d.id_producto).padStart(3, '0'),
        descripcion: d.descripcion,
        cantidad: Number(d.cantidad),
        precioUnitario: Number(d.precio_unitario),
        descuento: Number(d.descuento),
        subtotal: Number(d.subtotal)
      })),
      totales: [
        { etiqueta: `Subtotal IVA ${pct}%`, valor: Number(f.subtotal_gravado) },
        { etiqueta: 'Subtotal IVA 0%', valor: Number(f.subtotal_0) },
        { etiqueta: 'Subtotal sin impuestos', valor: Number(f.subtotal) },
        { etiqueta: 'Descuento', valor: Number(f.descuento) },
        { etiqueta: `IVA ${pct}%`, valor: Number(f.iva) },
        { etiqueta: 'Propina', valor: Number(f.propina) }
      ],
      total: Number(f.total),
      formaPago: pago?.forma_pago ?? '',
      valorPago: Number(pago?.valor ?? 0),
      plazoPago: pago ? pago.plazo + ' ' + pago.unidad_tiempo : ''
    };
  }

  // ==========================================
  // Generador del PDF (jsPDF / JavaScript)
  // ==========================================

  private generarPDF(d: DatosFactura): void {

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });

    const azul: Color = [30, 41, 59];
    const gris: Color = [241, 245, 249];
    const margen = 15;
    const ancho = 180;
    let y = 15;

    doc.setDrawColor(204, 204, 204);
    doc.setLineWidth(0.2);

    // ---------- Tabla reutilizable ----------
    const tabla = (columnas: Columna[], filas: string[][]): void => {
      doc.setFillColor(...azul);
      doc.rect(margen, y, ancho, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);

      let x = margen;
      for (const c of columnas) {
        doc.text(c.titulo, x + c.ancho / 2, y + 5.3, { align: 'center' });
        x += c.ancho;
      }
      y += 8;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(34, 34, 34);

      for (const fila of filas) {
        x = margen;
        fila.forEach((celda, i) => {
          const c = columnas[i];
          const alinear = c.alinear ?? 'center';
          const tx = alinear === 'left' ? x + 2 : alinear === 'right' ? x + c.ancho - 2 : x + c.ancho / 2;
          doc.text(celda, tx, y + 5, { align: alinear });
          doc.rect(x, y, c.ancho, 7.5);
          x += c.ancho;
        });
        y += 7.5;
      }
      y += 6;
    };

    const subtitulo = (texto: string): void => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...azul);
      doc.text(texto, margen, y);
      y += 4;
    };

    // ---------- 1. Encabezado ----------
    doc.rect(margen, y, 90, 50);
    doc.rect(margen + 90, y, 90, 50);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(...azul);
    doc.text(d.nombreComercial, margen + 5, y + 9);

    doc.setFontSize(10);
    doc.setTextColor(34, 34, 34);
    doc.text(d.razonSocial, margen + 5, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Dirección: ' + d.direccion, margen + 5, y + 22);
    doc.text(d.ciudad ? d.ciudad : 'Teléfono: ' + d.telefono, margen + 5, y + 27);
    if (d.ciudad) {
      doc.text('Teléfono: ' + d.telefono, margen + 5, y + 32);
      doc.text('Obligado a llevar contabilidad: ' + d.obligadoContabilidad, margen + 5, y + 37);
    } else {
      doc.text('Obligado a llevar contabilidad: ' + d.obligadoContabilidad, margen + 5, y + 32);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...azul);
    doc.text('FACTURA', margen + 95, y + 9);

    const datos: [string, string][] = [
      ['RUC:', d.ruc],
      ['No.:', d.numero],
      ['Emisión:', d.emision],
      ['Ambiente:', d.ambiente],
      ['Tipo emisión:', d.tipoEmision],
      ['Estado:', d.estado]
    ];

    let yd = y + 16;
    doc.setFontSize(9);
    doc.setTextColor(34, 34, 34);
    for (const [etq, valor] of datos) {
      doc.setFont('helvetica', 'bold');
      doc.text(etq, margen + 95, yd);
      doc.setFont('helvetica', 'normal');
      doc.text(valor, margen + 125, yd);
      yd += 5;
    }

    y += 58;

    // ---------- 2. Cliente ----------
    subtitulo('Datos del cliente');

    const celda = (etq: string, valor: string, x: number, w: number): void => {
      doc.setFillColor(...gris);
      doc.rect(x, y, 28, 8, 'FD');
      doc.rect(x + 28, y, w - 28, 8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(34, 34, 34);
      doc.text(etq, x + 2, y + 5.3);
      doc.setFont('helvetica', 'normal');
      doc.text(valor, x + 30, y + 5.3);
    };

    celda('Cliente:', d.cliente, margen, 90);
    celda('Identificación:', d.identificacion, margen + 90, 90);
    y += 8;
    celda('Dirección:', d.direccionCliente, margen, 90);
    celda('Teléfono:', d.telefonoCliente, margen + 90, 90);
    y += 8;
    celda('Correo:', d.correoCliente, margen, 180);
    y += 14;

    // ---------- 3. Detalle ----------
    subtitulo('Detalle de factura');

    tabla(
      [
        { titulo: 'Código', ancho: 18 },
        { titulo: 'Descripción', ancho: 62, alinear: 'left' },
        { titulo: 'Cant.', ancho: 16 },
        { titulo: 'P. unitario', ancho: 26, alinear: 'right' },
        { titulo: 'Descuento', ancho: 26, alinear: 'right' },
        { titulo: 'Subtotal', ancho: 32, alinear: 'right' }
      ],
      d.detalles.map((linea) => [
        linea.codigo,
        linea.descripcion,
        String(linea.cantidad),
        this.dinero(linea.precioUnitario),
        this.dinero(linea.descuento),
        this.dinero(linea.subtotal)
      ])
    );

    // ---------- 4. Totales ----------
    const xt = margen + ancho - 85;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(34, 34, 34);

    for (const t of d.totales) {
      doc.rect(xt, y, 85, 7);
      doc.text(t.etiqueta, xt + 2, y + 4.8);
      doc.text(this.dinero(t.valor), xt + 83, y + 4.8, { align: 'right' });
      y += 7;
    }

    doc.setFillColor(...azul);
    doc.rect(xt, y, 85, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text('VALOR TOTAL', xt + 2, y + 5.5);
    doc.text(this.dinero(d.total), xt + 83, y + 5.5, { align: 'right' });
    y += 20;

    // ---------- 5. Forma de pago ----------
    subtitulo('Forma de pago');

    tabla(
      [
        { titulo: 'Forma de pago', ancho: 100, alinear: 'left' },
        { titulo: 'Valor', ancho: 40, alinear: 'right' },
        { titulo: 'Plazo', ancho: 40 }
      ],
      [[d.formaPago, this.dinero(d.valorPago), d.plazoPago]]
    );

    // ---------- 6. Pie ----------
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Gracias por su compra. Documento generado con JavaScript (jsPDF).', 105, 285, { align: 'center' });

    // ---------- 7. Descargar ----------
    doc.save('Factura-JavaScript-' + d.numero + '.pdf');
  }
}
