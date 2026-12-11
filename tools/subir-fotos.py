#!/usr/bin/env python3
# DICKA · Sube las fotos de un ZIP (nombradas por número de empleado) al almacén de fotos.
# Uso:
#   python3 tools/subir-fotos.py ARCHIVO.zip https://TU-SITIO.netlify.app            # sube
#   python3 tools/subir-fotos.py ARCHIVO.zip https://TU-SITIO.netlify.app --simular  # solo cuenta, no sube
#   Si el sitio pide el código de acceso del Dojo, agrega --codigo y el código se pide al escribirlo (no se muestra ni se guarda).
# Si un número aparece más de una vez (por ejemplo 00021.jpg y 21.png), no se sube ninguna de esas fotos y se reportan.
import base64, getpass, json, sys, zipfile, urllib.request, urllib.error, urllib.parse, posixpath, http.cookiejar

MAX = 4 * 1024 * 1024
TIPO = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.jfif': 'image/jpeg', '.png': 'image/png'}

def normalizar(stem):
    s = stem.strip()
    return s.lstrip('0') or '0'

def main():
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(1)
    zip_path, base = sys.argv[1], sys.argv[2].rstrip('/')
    simular = '--simular' in sys.argv
    url = base + '/.netlify/functions/fotos'
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    if '--codigo' in sys.argv and not simular:
        codigo = getpass.getpass('Código de acceso del sitio: ').strip()
        datos = urllib.parse.urlencode({'codigo': codigo, 'ir': '/'}).encode()
        try:
            with opener.open(urllib.request.Request(base + '/acceso', data=datos, method='POST'), timeout=30) as r:
                pass
        except Exception as e:
            print(f'No se pudo validar el código: {e}'); sys.exit(1)
        if not any(c.name == 'dicka_acceso' for c in jar):
            print('El código no es correcto.'); sys.exit(1)
        print('Código aceptado.')
    z = zipfile.ZipFile(zip_path)
    candidatas, otros, grandes = {}, [], []
    for info in z.infolist():
        if info.is_dir():
            continue
        nombre = posixpath.basename(info.filename)
        stem, ext = posixpath.splitext(nombre)
        tipo = TIPO.get(ext.lower())
        if not tipo or not stem.isdigit():
            otros.append(info.filename); continue
        candidatas.setdefault(normalizar(stem), []).append((info.filename, tipo, info.file_size))
    # Números con más de una foto: no se sube ninguna de ellas
    repetidas = {num: [f for f, _, _ in lst] for num, lst in candidatas.items() if len(lst) > 1}
    elegidas = {}
    for num, lst in candidatas.items():
        if num in repetidas:
            continue
        ruta, tipo, tam = lst[0]
        if tam > MAX:
            grandes.append(ruta); continue
        elegidas[num] = (ruta, tipo)
    print(f'Fotos a subir: {len(elegidas)} · números repetidos (no se suben): {len(repetidas)} · muy grandes: {len(grandes)} · ignoradas: {len(otros)}')
    for num, archivos in sorted(repetidas.items(), key=lambda kv: int(kv[0])):
        print(f'  repetido {num}: ' + ', '.join(archivos))
    if simular:
        print('Modo simulación: no se subió nada.'); return
    ok = fallos = 0
    for num, (ruta, tipo) in sorted(elegidas.items(), key=lambda kv: int(kv[0])):
        data = base64.b64encode(z.read(ruta)).decode()
        req = urllib.request.Request(url, data=json.dumps({'num': num, 'tipo': tipo, 'base64': data}).encode(),
                                     headers={'content-type': 'application/json'}, method='POST')
        try:
            with opener.open(req, timeout=60) as r:
                json.loads(r.read()); ok += 1
        except urllib.error.HTTPError as e:
            fallos += 1; print(f'  falló {num} ({ruta}): HTTP {e.code}')
        except Exception as e:
            fallos += 1; print(f'  falló {num} ({ruta}): {e}')
    print(f'Subidas: {ok} · fallidas: {fallos}')

if __name__ == '__main__':
    main()
