# Lo ejecuta generar.py: guarda un libro con contraseña mediante LibreOffice. Uso: cifrar.py PERFIL ENTRADA SALIDA
import pathlib
import subprocess
import sys
import time

import uno
from com.sun.star.beans import PropertyValue

perfil, entrada, salida = sys.argv[1:]
oficina = subprocess.Popen(['soffice', perfil, '--headless', '--accept=pipe,name=paridadfixtures;urp;'])
try:
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
    for intento in range(60):
        try:
            contexto = resolver.resolve('uno:pipe,name=paridadfixtures;urp;StarOffice.ComponentContext')
            break
        except Exception:
            time.sleep(0.5)
    escritorio = contexto.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', contexto)
    prop = lambda n, v: PropertyValue(Name=n, Value=v)
    url = lambda ruta: pathlib.Path(ruta).resolve().as_uri()
    documento = escritorio.loadComponentFromURL(url(entrada), '_blank', 0, (prop('Hidden', True),))
    documento.storeToURL(url(salida), (prop('FilterName', 'Calc MS Excel 2007 XML'), prop('Password', 'ficticia')))
    documento.close(True)
    escritorio.terminate()
finally:
    try:
        oficina.wait(timeout=30)
    except subprocess.TimeoutExpired:
        oficina.kill()
