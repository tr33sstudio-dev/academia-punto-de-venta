"""
Exporta la tienda de Blender a archivos GLB optimizados para la web.

Uso (no modifica el .blend original; trabaja sobre una copia en memoria):
  blender.exe -b "RUTA\\EXITO.blend" --python herramientas\\exportar_glb.py -- "RUTA\\experiencia-web\\public\\modelos"

Genera:
  tienda.glb      -> escenario completo: estructura (piso, techo, paredes, lamparas),
                     estands separados (STAND_*) y el resto unido por coleccion
  personajes.glb  -> NPC con su pose actual "horneada" en la malla
  escena.json     -> luces de Blender y caja de cada estand (para la aplicacion)
"""
import bpy, sys, os, json
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.join(os.path.dirname(bpy.data.filepath), 'web')
os.makedirs(OUT, exist_ok=True)

# Limites de la tienda (coordenadas Blender)
XMIN, XMAX, YMIN, YMAX = -34.0, -3.8, 43.8, 62.5
# Colecciones que no van a la web (las crea la aplicacion en tiempo real o estan fuera de uso)
EXCLUIR_COLECCIONES = {'Productos_Retirados', 'Productos_Retirados_Huerta', 'Productos_Retirados_Despensa',
                       'Productos_Retirados_Whisky', 'Productos_Retirados_Papas', 'Productos_Retirados_Nevera',
                       'Nuevo_Gondola_Clientes_Productos', 'Camara_Recorrido', 'Tour_Video'}
# Colecciones que se mantienen como objetos separados (se pueden tocar en las actividades)
MANTENER_SEPARADO = {'Nuevo_Gondola_Clientes', 'Nuevo_POP', 'Nuevo_Caja_2', 'Nuevo_NPC'}

# Estructura del local: en Blender esta oculta para trabajar comodo, pero en la web se muestra.
ESTRUCTURA = {
    'Plane.002': 'ESTR_Piso',
    'Plane.003': 'ESTR_Techo',
    'Cube.006': 'ESTR_Cubierta',
    'Cube.001': 'ESTR_Cielo_Raso',
    'Cube.2057': 'ESTR_Muro_Fondo',
    'Cube.2058': 'ESTR_Muro_Frente',
    'Cube.049': 'ESTR_Muro_Fondo_B',
    'Cube.022': 'ESTR_Vitrina',
    'Cube': 'ESTR_Viga',
    'Cube.002': 'ESTR_Lampara_1', 'Cube.003': 'ESTR_Lampara_2',
    'Cube.004': 'ESTR_Lampara_3', 'Cube.005': 'ESTR_Lampara_4',
}

# Estands: todo lo que tenga su centro dentro del rectangulo se une en un solo objeto STAND_<id>.
# (xmin, xmax, ymin, ymax) en coordenadas Blender
ESTANDS = {
    'snacks':       (-26.4, -18.0, 48.45, 50.35),
    'huerta':       (-26.4, -18.0, 52.05, 53.95),
    'licores':      (-26.4, -18.0, 55.85, 57.75),
    'mascotas':     (-16.7, -8.3, 48.45, 50.35),
    'cuidado':      (-16.7, -8.3, 52.05, 53.95),
    'abarrotes':    (-16.7, -8.3, 55.85, 57.75),
    'panaderia':    (-19.2, -12.6, 58.55, 60.45),
    'refrigerados': (-26.8, -19.6, 58.55, 60.45),
    'lacteos':      (-6.6, -5.0, 49.9, 54.6),
    'carnes':       (-6.6, -5.0, 54.6, 59.0),
    'neveras':      (-28.8, -24.4, 45.5, 46.8),
    'whisky':       (-24.4, -19.6, 45.5, 46.9),
    'promocional':  (-7.95, -6.9, 49.2, 49.8),
}
# ---------------------------------------------------------------------------
# Ajustes para las actividades de la web (solo en la copia que se exporta; el .blend no cambia)
# ---------------------------------------------------------------------------
# Objetos sueltos que la web necesita por nombre (se exportan aparte, sin unir)
RENOMBRAR = {'Cube.3626': 'Caja2_Cuerpo', 'Cube.3625': 'Caja2_Mostrador'}
# Grupos que se exportan como un objeto aparte (la web los puede ocultar o tocar).
# col: coleccion; rect: (xmin, xmax, ymin, ymax, zmin, zmax) sobre la posicion del objeto; prefijo: nombre
WEB_GRUPOS = {
    'GRP_Planograma': {'col': 'Surtido_Productos', 'rect': (-15.76, -14.11, 56.0, 56.8, 1.38, 1.75)},
    'Caja2_Productos': {'col': 'Nuevo_Caja_2', 'prefijo': 'Caja2_Mix'},
}
# Productos que se quitan en la web: huecos de la caceria de agotados y lugares donde la web pone errores.
WEB_QUITAR = {
    # 5 huecos, uno por referencia del reporte (molida de res, costilla, pernil, chorizo y muslo de pollo)
    'agotados': ['CARNE_t1_m0_r0_L0_3', 'CARNE_t2_m1_r0_L0_1', 'CARNE_t3_m2_r0_L0_4', 'CARNE_t0_m3_r0_L0_2',
                 'CARNE_t1_m2_r0_L0_2'],
    'errores': ['FR_carne_res.022', 'FR_chorizo.002', 'FR_papas_congeladas.002'],  # el tercero, a la altura de los ojos (1,39 m)
}

MAX_TRIS_POR_GRUPO = 85_000
# Colecciones modeladas a mano con etiquetas: reducirlas deforma las texturas, se exportan tal cual
SIN_REDUCIR = {'Cuidado_Productos', 'Harinas_Productos', 'Surtido_Productos', 'Frescos_Productos', 'Lacteos_Productos'}
MAX_TEX = 1024

sc = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons) if o.type == 'MESH' else 0

def world_bbox(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return ([min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)])

def centro(o):
    mn, mx = world_bbox(o)
    return [(mn[i] + mx[i]) / 2 for i in range(3)]

def remove(o):
    bpy.data.objects.remove(o, do_unlink=True)

def bake_to_mesh(o):
    """Reemplaza un objeto (texto, modificadores, armature) por una malla con el resultado evaluado."""
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    new = bpy.data.objects.new(o.name + '_m', me)
    new.matrix_world = o.matrix_world.copy()
    for k in o.keys():
        if k.startswith('npc') or k.startswith('web'):
            new[k] = o[k]
    for c in o.users_collection:
        c.objects.link(new)
    name = o.name
    remove(o)
    new.name = name
    return new

# 0) Luces de Blender -> escena.json (la web las recrea con su propio motor)
luces = []
for o in sc.objects:
    if o.type != 'LIGHT':
        continue
    d = o.data
    dirv = (o.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
    luces.append({
        'nombre': o.name, 'tipo': d.type, 'p': [round(v, 3) for v in o.matrix_world.translation],
        'dir': [round(v, 3) for v in dirv], 'color': [round(c, 3) for c in d.color], 'energia': d.energy,
        'tam': [getattr(d, 'size', 0.1), getattr(d, 'size_y', getattr(d, 'size', 0.1))] if d.type == 'AREA' else None,
        'cono': getattr(d, 'spot_size', None),
    })

# 1) Mostrar la estructura oculta y renombrarla
for viejo, nuevo in ESTRUCTURA.items():
    o = bpy.data.objects.get(viejo)
    if not o:
        print('falta estructura', viejo); continue
    o.hide_set(False); o.hide_viewport = False; o.hide_render = False
    o.name = nuevo
estructura = {bpy.data.objects[n] for n in ESTRUCTURA.values() if n in bpy.data.objects}

# 1b) Colores procedurales (ColorRamp, ladrillo...) -> color fijo. glTF no los entiende y salian blancos (pan).
def _color_nodo(n):
    if n.type == 'VALTORGB':
        els = n.color_ramp.elements
        return [sum(e.color[i] for e in els) / len(els) for i in range(4)]
    if n.type in ('TEX_BRICK', 'TEX_CHECKER'):
        a, b = n.inputs['Color1'].default_value, n.inputs['Color2'].default_value
        return [(a[i] + b[i]) / 2 for i in range(4)]
    if n.type in ('MIX', 'MIX_RGB'):
        # mezcla (p. ej. licor con borde): se usa el color principal (A / Color1)
        for nombre in ('A', 'Color1'):
            s = next((i for i in n.inputs if i.name == nombre and i.enabled), None)
            if s is None:
                continue
            if s.links:
                return _color_nodo(s.links[0].from_node)
            return list(s.default_value)
    return None
for mat in bpy.data.materials:
    if not mat.use_nodes or not mat.node_tree:
        continue
    for p in [n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
        s = p.inputs['Base Color']
        if not s.links or s.links[0].from_node.type == 'TEX_IMAGE':
            continue
        col = _color_nodo(s.links[0].from_node)
        if col:
            mat.node_tree.links.remove(s.links[0])
            s.default_value = col
            print('color fijo', mat.name, [round(c, 2) for c in col[:3]])

# 1b2) Materiales sin Principled (mezcla de vidrio + transparente): glTF los exporta blancos y opacos.
#      Se reemplazan por un Principled transparente equivalente (botellas de las neveras).
for mat in bpy.data.materials:
    if not mat.use_nodes or not mat.node_tree or any(n.type == 'BSDF_PRINCIPLED' for n in mat.node_tree.nodes):
        continue
    if not any(n.type in ('BSDF_TRANSPARENT', 'BSDF_GLASS', 'BSDF_GLOSSY') for n in mat.node_tree.nodes):
        continue
    nt = mat.node_tree
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
    p = nt.nodes.new('ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value = (0.86, 0.92, 0.95, 1)
    p.inputs['Alpha'].default_value = 0.08
    p.inputs['Roughness'].default_value = 0.04
    for l in list(out.inputs['Surface'].links):
        nt.links.remove(l)
    nt.links.new(p.outputs['BSDF'], out.inputs['Surface'])
    mat.blend_method = 'BLEND'
    print('vidrio', mat.name)

# 1b3) Bolsas de papas y snacks: una sola imagen trae el frente y el reverso lado a lado, y el material elige
#      la mitad con nodos (UV -> dos Mapping -> Mix según UV.x > 1,5). glTF no entiende esos nodos y en la web
#      se veía la imagen entera estirada (y rayas en el reverso). Se "hornea" esa transformación en las UV.
def _uv_por_nodos(mat):
    nt = mat.node_tree
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.inputs['Vector'].is_linked), None)
    if not tex:
        return None
    mix = tex.inputs['Vector'].links[0].from_node
    if mix.type != 'MIX':
        return None
    entradas = {l.to_socket.identifier: l.from_node for l in nt.links if l.to_node == mix}
    fac = next((l.from_node for l in nt.links if l.to_node == mix and l.to_socket.name == 'Factor'), None)
    a = next((l.from_node for l in nt.links if l.to_node == mix and l.to_socket.name == 'A'), None)
    b = next((l.from_node for l in nt.links if l.to_node == mix and l.to_socket.name == 'B'), None)
    if not (fac and a and b and fac.type == 'MATH' and a.type == 'MAPPING' and b.type == 'MAPPING'):
        return None
    if fac.operation not in ('GREATER_THAN', 'LESS_THAN'):
        return None
    umbral = fac.inputs[1].default_value
    mayor = fac.operation == 'GREATER_THAN'
    def tr(m):
        s, t = m.inputs['Scale'].default_value, m.inputs['Location'].default_value
        return (s[0], s[1], t[0], t[1])
    ta, tb = tr(a), tr(b)
    def f(u, v):
        usa_b = (u > umbral) if mayor else (u < umbral)
        sx, sy, lx, ly = tb if usa_b else ta
        return (u * sx + lx, v * sy + ly)
    return tex, f

uv_hechos = set()
for mat in bpy.data.materials:
    if not mat.use_nodes or not mat.node_tree:
        continue
    r = _uv_por_nodos(mat)
    if not r:
        continue
    tex, f = r
    for me in bpy.data.meshes:
        idx = [i for i, m in enumerate(me.materials) if m == mat]
        if not idx or not me.uv_layers.active:
            continue
        uv = me.uv_layers.active.data
        for p in me.polygons:
            if p.material_index in idx and (me.name, p.index) not in uv_hechos:
                uv_hechos.add((me.name, p.index))
                for li in p.loop_indices:
                    uv[li].uv = f(uv[li].uv[0], uv[li].uv[1])
    # la imagen se lee directo de las UV ya transformadas
    nt = mat.node_tree
    for l in list(tex.inputs['Vector'].links):
        nt.links.remove(l)
    tex.extension = 'EXTEND'
    print('uv horneadas', mat.name)

# 1c) Objetos que la web toca por nombre
separados = set()
for viejo, nuevo in RENOMBRAR.items():
    o = bpy.data.objects.get(viejo)
    if o:
        o.name = nuevo; separados.add(o)
    else:
        print('falta objeto', viejo)

# 1d) Productos que se quitan (huecos y errores): se guarda su caja para la web
huecos = {}
for k, nombres in WEB_QUITAR.items():
    huecos[k] = []
    for n in nombres:
        o = bpy.data.objects.get(n)
        if not o:
            print('falta objeto', n); continue
        mn, mx = world_bbox(o)
        huecos[k].append({'nombre': n, 'min': [round(v, 3) for v in mn], 'max': [round(v, 3) for v in mx]})
        remove(o)

# 2) Quitar lo que no va
for o in list(sc.objects):
    if o in estructura or o in separados:
        continue
    cols = {c.name for c in o.users_collection}
    if cols & EXCLUIR_COLECCIONES or o.type in ('CAMERA', 'LIGHT', 'LIGHT_PROBE', 'SPEAKER'):
        remove(o); continue
    if o.name.startswith('Tag_'):
        remove(o); continue
    if o.type in ('MESH', 'FONT', 'CURVE') and not o.visible_get():
        remove(o); continue
    if o.type in ('MESH', 'FONT', 'CURVE'):
        c = centro(o)
        if not (XMIN < c[0] < XMAX and YMIN < c[1] < YMAX):
            remove(o); continue

dg = bpy.context.evaluated_depsgraph_get()

# 3) Personajes: hornear la pose en la malla
npc_col = bpy.data.collections.get('Nuevo_NPC')
npc_objs = []
if npc_col:
    for o in list(npc_col.objects):
        if o.type == 'MESH':
            npc_objs.append(bake_to_mesh(o))
    for o in list(npc_col.objects):
        if o.type == 'ARMATURE':
            remove(o)
    for n in npc_objs:
        n.parent = None

dg = bpy.context.evaluated_depsgraph_get()

# 4) Textos y objetos con modificadores -> mallas
for o in list(sc.objects):
    if o in npc_objs:
        continue
    if o.type in ('FONT', 'CURVE') or (o.type == 'MESH' and len(o.modifiers)):
        try:
            n = bake_to_mesh(o)
            if o in estructura:
                estructura.discard(o); estructura.add(n)
        except Exception as e:
            print('no se pudo convertir', o.name, e)
estructura = {bpy.data.objects[n] for n in ESTRUCTURA.values() if n in bpy.data.objects}

# 5) Agrupar: estands por posicion, el resto por coleccion
def join(objs, name):
    objs = [o for o in objs if o.type == 'MESH']
    if not objs:
        return None
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]

def reducir(j):
    t = tris(j)
    if t > MAX_TRIS_POR_GRUPO:
        ratio = max(0.06, MAX_TRIS_POR_GRUPO / t)
        m = j.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        bpy.context.view_layer.update()
        d = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(j.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d)
        j.modifiers.clear(); old = j.data; j.data = me; bpy.data.meshes.remove(old)
    return t

# 5n) Productos de la nevera de bebidas y helados: se exportan SUELTOS (sin unir ni simplificar).
#     Comparten malla, asi que en la web son instancias (pesan poco). Antes se unian y se reducian
#     y las etiquetas se deformaban. Ademas la actividad de Share of Shelf los cambia de lugar.
#     Cada uno lleva su marca en la propiedad 'marca' (sale en los extras del glTF).
NEVERA_COL = 'Nevera_Productos'
REPETIR_ETIQUETA = {'PROD_vaso_': 3, 'PROD_tarro_': 3}   # la imagen de la caja de helado se repite N veces alrededor del envase
DECIMAR_DATOS = {'PROD_gatorade_600': 0.5}               # 3.000 caras por botella: se simplifica solo esa malla

def decimar_datos(me, ratio):
    tmp = bpy.data.objects.new('tmp_decimar', me.copy()); sc.collection.objects.link(tmp)
    m = tmp.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
    bpy.context.view_layer.update()
    d = bpy.context.evaluated_depsgraph_get()
    nuevo = bpy.data.meshes.new_from_object(tmp.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d)
    viejo = tmp.data; bpy.data.objects.remove(tmp, do_unlink=True); bpy.data.meshes.remove(viejo)
    return nuevo

col_nev = bpy.data.collections.get(NEVERA_COL)
nevera_objs = []
if col_nev:
    datos_listos = {}
    n_nev = 0
    for o in list(col_nev.all_objects):
        if o.type != 'MESH' or o.name not in sc.objects:
            continue
        me = o.data
        if me.name not in datos_listos:
            for pref, k in REPETIR_ETIQUETA.items():
                if me.name.startswith(pref):
                    uv = me.uv_layers.active
                    idx = {i for i, m in enumerate(me.materials) if m and 'Etiqueta' in m.name}
                    for p in me.polygons:
                        if p.material_index in idx:
                            for li in p.loop_indices:
                                uv.data[li].uv.x *= k
            datos_listos[me.name] = decimar_datos(me, DECIMAR_DATOS[me.name]) if me.name in DECIMAR_DATOS else me
            # Draco no comprime un material cuya UV es constante (tapas con v = 1 en todos los puntos):
            # se mueve un poquito un punto para que el rango no sea cero.
            dm = datos_listos[me.name]; uvl = dm.uv_layers.active
            if uvl:
                por_mat = {}
                for p in dm.polygons:
                    por_mat.setdefault(p.material_index, []).extend(p.loop_indices)
                for lis in por_mat.values():
                    for eje in (0, 1):
                        vals = [uvl.data[li].uv[eje] for li in lis]
                        if vals and max(vals) - min(vals) < 1e-6:
                            uvl.data[lis[0]].uv[eje] += 0.002
        o.data = datos_listos[me.name]
        propias = [s.material.name for s in o.material_slots if s.link == 'OBJECT' and s.material]
        marca = propias[0] if propias else me.name
        for pref in ('TEX_', 'HELADO_', 'PROD_'):
            if marca.startswith(pref):
                marca = marca[len(pref):]
        o['marca'] = marca
        separados.add(o); nevera_objs.append(o)
        n_nev += 1
    print(f'nevera: {n_nev} productos sueltos, {len(datos_listos)} mallas')

# 5a) Grupos de la web: se unen aparte y no entran en el estand
info_grupos = {}
en_escena = set(sc.objects)
for nombre, f in WEB_GRUPOS.items():
    col = bpy.data.collections.get(f['col'])
    if not col:
        print('falta coleccion', f['col']); continue
    lista = []
    for o in col.all_objects:
        if o.type != 'MESH' or o not in en_escena:
            continue
        if 'prefijo' in f and not o.name.startswith(f['prefijo']):
            continue
        if 'rect' in f:
            x0, x1, y0, y1, z0, z1 = f['rect']; p = o.matrix_world.translation
            if not (x0 < p.x < x1 and y0 < p.y < y1 and z0 < p.z < z1):
                continue
        lista.append(o)
    if not lista:
        print('grupo vacio', nombre); continue
    cajas = [world_bbox(o) for o in lista]
    j = join(lista, nombre)
    separados.add(j)
    mn, mx = world_bbox(j)
    info_grupos[nombre] = {'min': [round(v, 3) for v in mn], 'max': [round(v, 3) for v in mx],
                           'objetos': len(cajas)}
    print(f'grupo {nombre}: {len(cajas)} objetos, {tris(j)} triangulos')

estands = {k: [] for k in ESTANDS}
grupos = {}
for o in list(sc.objects):
    if o.type != 'MESH' or o in npc_objs or o in estructura or o in separados:
        continue
    col = o.users_collection[0].name if o.users_collection else 'Scene'
    if col in MANTENER_SEPARADO:
        continue
    c = centro(o)
    dueno = next((k for k, (x0, x1, y0, y1) in ESTANDS.items() if x0 < c[0] < x1 and y0 < c[1] < y1), None)
    if dueno:
        estands[dueno].append(o)
    else:
        grupos.setdefault(col, []).append(o)

info_estands = {}
for k, objs in estands.items():
    # primero se reduce cada coleccion por separado (asi no se pierden productos pequenos como botellas)
    por_col = {}
    for o in objs:
        por_col.setdefault(o.users_collection[0].name if o.users_collection else 'Scene', []).append(o)
    partes = []
    t = 0
    for col, lista in por_col.items():
        p = join(lista, f'tmp_{k}_{col}')
        if p:
            t += tris(p) if col in SIN_REDUCIR else reducir(p)
            partes.append(p)
    j = join(partes, 'STAND_' + k)
    if not j:
        print('estand vacio', k); continue
    mn, mx = world_bbox(j)
    info_estands[k] = {'min': [round(v, 3) for v in mn], 'max': [round(v, 3) for v in mx]}
    print(f'STAND_{k}: {t} -> {tris(j)} triangulos')

for col, objs in grupos.items():
    j = join(objs, 'G_' + col.replace(' ', '_'))
    if j:
        t = reducir(j)
        print(f'{col}: {t} -> {tris(j)} triangulos')

# 6) Texturas a maximo MAX_TEX px
for img in bpy.data.images:
    try:
        if img.size[0] > MAX_TEX or img.size[1] > MAX_TEX:
            f = MAX_TEX / max(img.size)
            img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
    except Exception as e:
        print('textura', img.name, e)

# 7) Exportar
common = dict(export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True,
              export_lights=False, export_cameras=False, export_animations=False,
              export_image_format='WEBP', export_image_quality=82,
              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)

def export(objs, fname, draco=True):
    for o in sc.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname), **{**common, 'export_draco_mesh_compression_enable': draco})
    print('exportado', fname, round(os.path.getsize(os.path.join(OUT, fname)) / 1048576, 1), 'MB')

# los productos de la nevera van aparte y sin Draco (el codificador falla con esas mallas sueltas)
export([o for o in sc.objects if o.type == 'MESH' and o not in npc_objs and o not in nevera_objs], 'tienda.glb')
export(nevera_objs, 'nevera.glb', draco=False)
export(npc_objs, 'personajes.glb')
with open(os.path.join(OUT, 'escena.json'), 'w', encoding='utf-8') as f:
    json.dump({'luces': luces, 'estands': info_estands, 'grupos': info_grupos, 'huecos': huecos}, f, ensure_ascii=False, indent=1)
print('exportado escena.json', len(luces), 'luces', len(info_estands), 'estands')
print('TOTAL TRIANGULOS TIENDA', sum(tris(o) for o in sc.objects if o.type == 'MESH' and o not in npc_objs))
