# Genera los .xlsx de prueba con productores independientes de nuestro lector. Datos inventados.
# Requiere openpyxl, xlsxwriter y LibreOffice («soffice» en el PATH, con su módulo «uno» en /usr/bin/python3).
# Generados con openpyxl 3.1.5, XlsxWriter 3.2.9 y LibreOffice 24.2.7. Uso: python3 generar.py
import datetime
import os
import shutil
import subprocess
import tempfile

import openpyxl
import xlsxwriter
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont

AQUI = os.path.dirname(os.path.abspath(__file__))
CABECERA = ['id', 'sexo', 'grupo', 'horas', 'salario_base', 'pagas_extra', 'complemento:Antigüedad']
destino = lambda nombre: os.path.join(AQUI, nombre)


def con_openpyxl():
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = 'Nómina 2025'
    hoja.append(CABECERA)
    rico = CellRichText(['I+D & ', TextBlock(InlineFont(b=True), '<Calidad>')])
    hoja.append([42, 'mujer', rico, 1760, 37.125, 1.76, 0])
    hoja.append([43, 'hombre', rico, 1760.5, 20000.5, 1760, 100.25])
    hoja.append(['A-3', 'mujer', 'Almacén', '1.700', '20.000,50', None, None])
    hoja.append([1004, 'hombre', 'Almacén', 1700, 21000, 0, None])
    for fila in (2, 3):
        hoja.cell(fila, 1).number_format = '00000'
    hoja.row_dimensions[4].hidden = True
    hoja.column_dimensions['G'].hidden = True
    libro.create_sheet('Notas').sheet_state = 'hidden'
    libro['Notas'].append(['no se lee'])
    libro.create_sheet('Resumen').append(['tampoco se lee'])
    libro.save(destino('openpyxl.xlsx'))


def con_xlsxwriter():
    # «constant_memory» escribe las cadenas en línea, sin tabla compartida.
    libro = xlsxwriter.Workbook(destino('xlsxwriter.xlsx'), {'constant_memory': True})
    hoja = libro.add_worksheet('Plantilla')
    hoja.write_row(0, 0, CABECERA[:5])
    hoja.write_row(1, 0, [1, 'mujer', 'Ventas "norte" & sur', 1760, 18000.75])
    hoja.write_row(2, 0, [2, 'hombre', ' Ventas _x000D_ ', 1760, 19000])
    libro.close()
    # XlsxWriter no calcula: guarda un 0 de relleno y pide recalcular al abrir.
    libro = xlsxwriter.Workbook(destino('xlsxwriter-formula.xlsx'))
    hoja = libro.add_worksheet('Plantilla')
    hoja.write_row(0, 0, CABECERA[:5])
    hoja.write_row(1, 0, [1, 'mujer', 'Ventas', 1760])
    hoja.write_formula('E2', '=9000*2')
    libro.close()


def con_libreoffice(tmp):
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = 'Datos'
    hoja.append(CABECERA[:5])
    hoja.append([7, 'mujer', '="Alma"&"cén"', 1760, '=9000*2'])
    hoja.append([8, 'hombre', 'Almacén', '=880*2', 20000.5])
    libro.create_sheet('Otra').append(['x'])
    libro.save(os.path.join(tmp, 'libreoffice.xlsx'))

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = 'Datos'
    hoja.append(CABECERA[:5])
    hoja.append([1, 'mujer', True, '=1/0', '=NA()'])
    hoja.append([2, 'hombre', 'A', datetime.date(2025, 1, 31), 20000])
    hoja.append([3, 'hombre', '=1/0', 1760, 20000])
    hoja.append([4, 'mujer', 'A', 1760, 20000])
    hoja.merge_cells('C5:C6')
    hoja.append([5, 'mujer', None, 1760, 20000])
    libro.save(os.path.join(tmp, 'libreoffice-bloqueos.xlsx'))

    salida = os.path.join(tmp, 'salida')
    perfil = '-env:UserInstallation=file://' + os.path.join(tmp, 'perfil')
    convertir = lambda formato, *ficheros: subprocess.run(
        ['soffice', perfil, '--headless', '--convert-to', formato, '--outdir', salida, *ficheros], check=True)
    fuentes = [os.path.join(tmp, n) for n in ('libreoffice.xlsx', 'libreoffice-bloqueos.xlsx')]
    convertir('xlsx:Calc MS Excel 2007 XML', *fuentes)
    convertir('xls', fuentes[0])
    for nombre in ('libreoffice.xlsx', 'libreoffice-bloqueos.xlsx', 'libreoffice.xls'):
        shutil.copy(os.path.join(salida, nombre), destino(nombre))
    # Con contraseña solo se puede guardar a través de la API UNO.
    subprocess.run(['/usr/bin/python3', os.path.join(AQUI, 'cifrar.py'), perfil,
                    destino('libreoffice.xlsx'), destino('libreoffice-cifrado.xlsx')], check=True)


con_openpyxl()
con_xlsxwriter()
with tempfile.TemporaryDirectory() as carpeta:
    con_libreoffice(carpeta)
