"""
Corta los audios largos (lotes) generados con Gemini en una frase por archivo.

Cada lote es <id>.wav + <id>.json ([{"t": texto, "archivo": ruta_mp3}, ...]) en la carpeta indicada.
1. Transcribe el lote con Whisper (tiempos por palabra).
2. Alinea las palabras de la transcripción con las de las frases (difflib) y ubica dónde empieza y termina cada una.
3. Corta en el punto más silencioso entre una frase y la siguiente, y guarda cada frase como MP3.
4. Si una frase no se reconoce bien (menos del 70 % de sus palabras), no se guarda: queda pendiente.

Uso: python herramientas/cortar_lotes.py herramientas/.lotes
Requiere: pip install faster-whisper av numpy
"""
import sys, os, json, glob, re, unicodedata, difflib
import av, numpy as np
from faster_whisper import WhisperModel

SR = 24000


def normal(w):
    w = unicodedata.normalize('NFD', w.lower())
    w = ''.join(c for c in w if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9ñ]', '', w)


def palabras(t):
    return [p for p in (normal(x) for x in re.split(r'\s+', t)) if p]


def leer_audio(ruta, sr):
    c = av.open(ruta)
    r = av.AudioResampler(format='flt', layout='mono', rate=sr)
    a = np.concatenate([x.to_ndarray().reshape(-1) for fr in c.decode(audio=0) for x in r.resample(fr)])
    c.close()
    return a.astype(np.float32)


def guardar_mp3(muestras, ruta):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    o = av.open(ruta, 'w')
    s = o.add_stream('mp3', rate=SR)
    s.bit_rate = 64000
    s.layout = 'mono'
    pcm = (np.clip(muestras, -1, 1) * 32767).astype(np.int16).reshape(1, -1)
    fr = av.AudioFrame.from_ndarray(pcm, format='s16', layout='mono')
    fr.sample_rate = SR
    for p in s.encode(fr):
        o.mux(p)
    for p in s.encode(None):
        o.mux(p)
    o.close()


def punto_silencioso(a, desde, hasta):
    """Muestra con menos energía entre desde y hasta (en muestras)."""
    desde, hasta = max(0, desde), min(len(a), hasta)
    if hasta - desde < 480:
        return (desde + hasta) // 2
    v = 240
    tramo = a[desde:hasta]
    n = len(tramo) // v
    e = (tramo[:n * v].reshape(n, v) ** 2).mean(1)
    return desde + int(np.argmin(e)) * v + v // 2


def procesar(modelo, base):
    lista = json.load(open(base + '.json', encoding='utf8'))
    a = leer_audio(base + '.wav', SR)
    a16 = leer_audio(base + '.wav', 16000)
    # pausas entre frases: silencios de al menos 0,5 s entre tramos de voz (en muestras)
    tv = tramos_de_voz(a, pausa_min=0.5)
    pausas = [(tv[k][1], tv[k + 1][0]) for k in range(len(tv) - 1)]
    segs, _ = modelo.transcribe(a16, language='es', word_timestamps=True, beam_size=1, vad_filter=False)
    trans = [(normal(w.word), w.start, w.end) for s in segs for w in s.words if normal(w.word)]
    # palabras esperadas, cada una con el número de frase a la que pertenece
    esperadas, duena = [], []
    for i, f in enumerate(lista):
        for p in palabras(f['t']):
            esperadas.append(p)
            duena.append(i)
    m = difflib.SequenceMatcher(None, esperadas, [w for w, _, _ in trans], autojunk=False)
    tiempos = {}  # frase -> [inicio, fin, aciertos]
    for b in m.get_matching_blocks():
        for k in range(b.size):
            i = duena[b.a + k]
            _, ini, fin = trans[b.b + k]
            t = tiempos.setdefault(i, [ini, fin, 0])
            t[0] = min(t[0], ini); t[1] = max(t[1], fin); t[2] += 1
    total = {i: len(palabras(f['t'])) for i, f in enumerate(lista)}
    ok, mal = 0, []
    orden = sorted(tiempos)
    for pos, i in enumerate(orden):
        ini, fin, aciertos = tiempos[i]
        if aciertos < max(1, 0.7 * total[i]):
            mal.append(lista[i]['t']); continue
        # límites: punto más silencioso entre la frase anterior/siguiente y esta
        prev_fin = tiempos[orden[pos - 1]][1] if pos > 0 else 0
        sig_ini = tiempos[orden[pos + 1]][0] if pos + 1 < len(orden) else len(a) / SR
        # la primera frase del lote empieza al comienzo del audio y la última termina al final
        # (si Whisper no reconoce la primera o la última palabra, no se corta un pedazo); el silencio se recorta abajo
        # El corte va en la pausa entre frases (≥ 0,5 s) más cercana a esta frase:
        # - si Whisper no reconoció la frase anterior (por ejemplo «Vista cenital»), no se arrastra un pedazo de ella;
        # - si no reconoció la primera palabra de esta (un número, «Nombre,»), no se corta: la pausa está antes.
        p0, p1 = int(prev_fin * SR) - 2400, int(ini * SR) + 2400
        antes = [g for g in pausas if g[0] >= p0 and g[1] <= p1]
        if i == 0: a0 = 0
        elif antes: a0 = max(0, antes[-1][1] - int(0.05 * SR))
        else: a0 = punto_silencioso(a, int(prev_fin * SR), int(ini * SR)) if pos > 0 else max(0, int((ini - 0.15) * SR))
        q0, q1 = int(fin * SR) - 2400, int(sig_ini * SR) + 2400
        despues = [g for g in pausas if g[0] >= q0 and g[1] <= q1]
        if i == len(lista) - 1: a1 = len(a)
        elif despues: a1 = min(len(a), despues[0][0] + int(0.1 * SR))
        else: a1 = punto_silencioso(a, int(fin * SR), int(sig_ini * SR)) if pos + 1 < len(orden) else min(len(a), int((fin + 0.4) * SR))
        trozo = a[a0:a1].copy()
        # recorta silencios largos en los bordes y suaviza la entrada/salida
        umbral = max(np.abs(trozo).max() * 0.02, 1e-4) if len(trozo) else 0
        sonido = np.where(np.abs(trozo) > umbral)[0]
        if len(sonido):
            trozo = trozo[max(0, sonido[0] - int(0.06 * SR)): min(len(trozo), sonido[-1] + int(0.12 * SR))]
        f = min(len(trozo) // 4, int(0.012 * SR))
        if f > 0:
            trozo[:f] *= np.linspace(0, 1, f); trozo[-f:] *= np.linspace(1, 0, f)
        guardar_mp3(trozo, lista[i]['archivo'])
        ok += 1
    for i in range(len(lista)):
        if i not in tiempos:
            mal.append(lista[i]['t'])
    # Respaldo para frases cortas (nombres, etiquetas) que Whisper no ubica: si el lote tiene tantos
    # tramos de voz separados por pausas como frases, cada tramo es una frase, en orden.
    if mal:
        # la pausa entre frases dura ~0,7 s; se prueba con varios umbrales hasta que el número de tramos coincida
        tramos = next((t for p in (0.6, 0.7, 0.5, 0.8) if len(t := tramos_de_voz(a, pausa_min=p)) == len(lista)), tramos_de_voz(a))
        if len(tramos) == len(lista):
            for i, f in enumerate(lista):
                if f['t'] in mal:
                    t0, t1 = tramos[i]
                    trozo = a[max(0, t0 - int(0.06 * SR)): min(len(a), t1 + int(0.12 * SR))].copy()
                    k = min(len(trozo) // 4, int(0.012 * SR))
                    if k > 0:
                        trozo[:k] *= np.linspace(0, 1, k); trozo[-k:] *= np.linspace(1, 0, k)
                    guardar_mp3(trozo, f['archivo'])
                    ok += 1
            mal = []
        else:
            print(f'  (respaldo por pausas: {len(tramos)} tramos para {len(lista)} frases, no coincide)')
    return ok, mal


def tramos_de_voz(a, pausa_min=0.45, voz_min=0.12):
    """Tramos [inicio, fin] (en muestras) con voz, separados por silencios de al menos pausa_min segundos."""
    v = int(0.02 * SR)
    n = len(a) // v
    e = np.sqrt((a[:n * v].reshape(n, v) ** 2).mean(1))
    umbral = max(e.max() * 0.04, np.percentile(e, 20) * 3, 1e-4)
    activo = e > umbral
    tramos, ini, ult = [], None, None
    for k, s in enumerate(activo):
        if s:
            if ini is None:
                ini = k
            elif (k - ult) * 0.02 > pausa_min:
                tramos.append([ini, ult]); ini = k
            ult = k
    if ini is not None:
        tramos.append([ini, ult])
    return [(i * v, (f + 1) * v) for i, f in tramos if (f - i + 1) * 0.02 >= voz_min]


def main():
    carpeta = sys.argv[1]
    lotes = sorted(w for w in glob.glob(os.path.join(carpeta, '*.wav')) if not w.endswith('.hecho.wav'))
    if not lotes:
        print('No hay lotes por cortar'); return
    modelo = WhisperModel('small', device='cpu', compute_type='int8')
    total_ok, total_mal = 0, []
    for wav in lotes:
        base = wav[:-4]
        ok, mal = procesar(modelo, base)
        total_ok += ok; total_mal += mal
        print(f'{os.path.basename(base)}: {ok} frases guardadas, {len(mal)} sin reconocer', flush=True)
        os.replace(wav, base + '.hecho.wav')
    print(json.dumps({'guardadas': total_ok, 'sin_reconocer': total_mal}, ensure_ascii=False))


if __name__ == '__main__':
    main()
