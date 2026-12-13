import { Routes } from '@angular/router';
import { Inicio } from './pages/inicio/inicio';
import { Clientes } from './pages/clientes/clientes';
import { Productos } from './pages/productos/productos';
import { Facturas } from './pages/facturas/facturas';
import { FacturaJavascript } from './pages/factura-javascript/factura-javascript';

export const routes: Routes = [
    {
        path:'',
        component:Inicio,
        pathMatch:'full'
    },
    {
        path:'inicio',
        component:Inicio
    },
    {
        path:'clientes',
        component:Clientes
    },
    {
        path:'productos',
        component:Productos
    },
    {
        path:'facturas',
        component:Facturas
    },
    {
        path:'factura-javascript',
        component:FacturaJavascript
    }
];
