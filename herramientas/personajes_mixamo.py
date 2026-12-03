"""
Arma personajes.glb con personajes de Mixamo (realistas, con esqueleto y animación de reposo).

Uso (Blender en segundo plano, no toca EXITO.blend):
  blender.exe -b --factory-startup --python herramientas\\personajes_mixamo.py -- "C:\\Users\\User\\Desktop\\Exito\\mixamo" "public\\modelos\\personajes.glb"

Cada FBX se descargó de mixamo.com «With Skin» con «Breathing Idle». Las animaciones extra de don Carlos
(«Talking», «Angry») van «Without Skin». Cada personaje queda en el lugar, la altura y la orientación de su
NPC anterior (datos de RIG_NPC_* en EXITO.blend). Animaciones en el GLB: <NPC>__reposo, y para el administrador
también <NPC>__hablar y <NPC>__enojo.
"""
import bpy, sys, os, math

args = sys.argv[sys.argv.index('--') + 1:]
ORIGEN, SALIDA = args[0], args[1]
TEX = 512          # lado máximo de las texturas para la web
DECIMAR = 0.25     # proporción de triángulos que se conserva

# nombre en la web: (archivo, posición Blender, giro Z en grados, altura en metros)
PERSONAJES = {
    'NPC_Admin_MalGenio':   ('Joe_admin.fbx',         (-9.10, 47.40), 43,   1.78),
    'NPC_Mercaderista':     ('Remy_mercaderista.fbx', (-8.35, 46.60), -137, 1.74),
    'NPC_Cajera_Caja2':     ('Kate_cajera.fbx',       (-30.66, 48.58), 90,  1.63),
    'NPC_Cliente_Afanado':  ('Brian_afanado.fbx',     (-21.60, 58.25), -90, 1.77),
    'NPC_Cliente_Alto':     ('Josh_alto.fbx',         (-11.60, 48.15), 180, 1.92),
    'NPC_Cliente_Amable':   ('Martha_amable.fbx',     (-22.65, 50.50), 90,  1.62),
    'NPC_Cliente_Bajito':   ('Bryce_bajito.fbx',      (-13.40, 48.15), 180, 1.60),
    'NPC_Cliente_Enojado':  ('Leonard_enojado.fbx',   (-26.85, 49.70), 0,   1.74),
    'NPC_Cliente_Hablador': ('Jody_hablador.fbx',     (-21.90, 50.50), -90, 1.68),
}
EXTRA_ADMIN = {'hablar': 'anim_Joe_Talking.fbx', 'enojo': 'anim_Joe_Angry.fbx'}

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 30


def importar(ruta):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=ruta, automatic_bone_orientation=False, ignore_leaf_bones=True)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    arm = next(o for o in nuevos if o.type == 'ARMATURE')
    return arm, [o for o in nuevos if o.type == 'MESH'], nuevos


def altura(mallas):
    dg = bpy.context.evaluated_depsgraph_get()
    zs = []
    for m in mallas:
        me = m.evaluated_get(dg).to_mesh()
        zs += [(m.matrix_world @ v.co).z for v in me.vertices]
        m.evaluated_get(dg).to_mesh_clear()
    return max(zs) - min(zs), min(zs)


def nla(arm, accion, nombre):
    accion.name = nombre
    accion.use_fake_user = True
    ad = arm.animation_data or arm.animation_data_create()
    pista = ad.nla_tracks.new(); pista.name = nombre
    pista.strips.new(nombre, int(accion.frame_range[0]), accion)


def corregir_udim(m):
    """Mixamo reparte las texturas en dos tiles (1001 y 1002), pero el material solo trae la del 1001.
    Si la malla está en otro tile (zapatos, accesorios), se le da su propia textura y se corren sus UV."""
    uv = m.data.uv_layers.active
    if not uv or not m.active_material or not m.active_material.node_tree: return
    us = sorted(d.uv.x for d in uv.data)
    if not us: return
    tile = math.floor(us[len(us) // 2])
    tex = next((n for n in m.active_material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'diffuse' in n.image.name.lower()), None)
    if not tex: return
    nombre_img = tex.image.name
    actual = next((t for t in range(1001, 1011) if str(t) in nombre_img), None)
    if actual is None or actual - 1001 == tile: return
    buscado = nombre_img.replace(str(actual), str(1001 + tile))
    img = bpy.data.images.get(buscado) or next((im for im in bpy.data.images if im.name.split('.')[0] == buscado.split('.')[0]), None)
    if img is None:
        ruta = os.path.join(os.path.dirname(bpy.path.abspath(tex.image.filepath)), os.path.basename(bpy.path.abspath(tex.image.filepath)).replace(str(actual), str(1001 + tile)))
        if os.path.exists(ruta): img = bpy.data.images.load(ruta)
    if img is None:
        print('sin textura para', m.name, buscado); return
    mat = m.active_material.copy(); mat.name = f'{m.active_material.name}_{1001 + tile}'
    next(n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image == tex.image).image = img
    m.active_material = mat
    for d in uv.data: d.uv.x -= tile
    print('udim', m.name, '->', img.name)


def quitar_pies(mallas):
    """Los pies del cuerpo atraviesan el calzado al reducir la malla: se borran los que quedan dentro (no se ven)."""
    import bmesh
    zapatos = [m for m in mallas if any(k in m.name.lower() for k in ('shoe', 'sneaker', 'boot', 'heel'))]
    cuerpos = [m for m in mallas if 'body' in m.name.lower()]
    if not zapatos or not cuerpos: return
    tope = min(max((z.matrix_world @ v.co).z for v in z.data.vertices) for z in zapatos)
    piso = min(min((z.matrix_world @ v.co).z for v in z.data.vertices) for z in zapatos)
    corte = piso + (tope - piso) * 0.75
    for c in cuerpos:
        bm = bmesh.new(); bm.from_mesh(c.data)
        borrar = [v for v in bm.verts if (c.matrix_world @ v.co).z < corte]
        bmesh.ops.delete(bm, geom=borrar, context='VERTS'); bm.to_mesh(c.data); bm.free()
        print('pies', c.name, len(borrar))


def crear_boca(mallas, linea=1.582, bisagra=(0.0, 1.60), angulo=0.11):
    """Joe no tiene hueso de mandíbula ni gestos: se crea la forma «boca» (boca abierta) girando la quijada
    sobre la bisagra. Medidas en metros de la pose original del FBX (cara hacia -Y). La web la mueve con la voz."""
    cuerpo = next((m for m in mallas if 'body' in m.name.lower()), None)
    if not cuerpo: return
    mw = cuerpo.matrix_world.copy(); inv = mw.inverted()
    cuerpo.shape_key_add(name='Basis', from_mix=False)
    sk = cuerpo.shape_key_add(name='boca', from_mix=False)
    sk.value = 0.0   # cerrada por defecto
    by, bz = bisagra
    ca, sa = math.cos(angulo), math.sin(angulo)
    suave = lambda t: 0.0 if t <= 0 else 1.0 if t >= 1 else t * t * (3 - 2 * t)
    movidos = 0
    for i, v in enumerate(cuerpo.data.vertices):
        p = mw @ v.co
        # entre los labios el corte es neto; hacia las comisuras y las mejillas la piel se estira de a poco
        ax = abs(p.x)
        rampa = 0.004 + 0.05 * suave((ax - 0.018) / 0.03)
        w = suave((linea - p.z + rampa * 0.2) / rampa) * suave((p.z - 1.49) / 0.035) * suave((0.02 - p.y) / 0.05) * suave((0.075 - ax) / 0.035)
        if w <= 0: continue
        dy, dz = p.y - by, p.z - bz
        a = angulo * w; c, s_ = math.cos(a), math.sin(a)
        q = p.copy(); q.y = by + dy * c - dz * s_; q.z = bz + dy * s_ + dz * c
        sk.data[i].co = inv @ q; movidos += 1
    print('boca', cuerpo.name, movidos)


def _fcurves(accion):
    """Curvas de una acción (Blender 4.4+ guarda las curvas en capas y canales)."""
    try:
        return list(accion.fcurves)
    except Exception:
        return [fc for capa in accion.layers for tira in capa.strips for cb in tira.channelbags for fc in cb.fcurves]


def a_metros(arm, mallas):
    """Mixamo viene en centímetros (armadura a escala 0,01): los huesos quedaban con números de miles y en el
    celular, que calcula con menos decimales, los personajes temblaban como gelatina. Se aplica la escala
    (esqueleto y mallas en metros) y los desplazamientos de las animaciones se pasan también a metros."""
    sc = arm.scale.x
    if abs(sc - 1) < 1e-6: return
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    for m in mallas: m.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    acciones = {t.strips[0].action for t in arm.animation_data.nla_tracks if t.strips and t.strips[0].action}
    for a in acciones:
        for fc in _fcurves(a):
            if fc.data_path.endswith('.location'):
                for kp in fc.keyframe_points:
                    kp.co[1] *= sc; kp.handle_left[1] *= sc; kp.handle_right[1] *= sc
                fc.update()


def al_origen(arm, nombre, mallas):
    """Cada personaje se exporta en el origen y la web lo ubica en la tienda (extras «pos» y «giro»).
    El exportador guarda los vértices de las mallas con esqueleto en coordenadas del mundo: si el personaje
    quedaba en su puesto (a ~47 m del origen), huesos y vértices manejaban números grandes y en el celular,
    que calcula con menos decimales, los personajes temblaban como gelatina."""
    pos = list(arm.location); giro = arm.rotation_euler.z
    arm.location = (0, 0, 0)
    arm.rotation_euler = (arm.rotation_euler.x, arm.rotation_euler.y, 0)
    bpy.context.view_layer.update()
    vacio = bpy.data.objects.new(nombre, None)
    bpy.context.scene.collection.objects.link(vacio)
    vacio['pos'] = pos          # metros, ejes de Blender (x, y, z arriba)
    vacio['giro'] = giro        # radianes alrededor del eje vertical
    arm.name = nombre + '_esqueleto'
    vacio.name = nombre
    arm.parent = vacio
    arm.matrix_parent_inverse.identity()


def agregar_extras_admin(arm, nombre):
    """Animaciones extra de don Carlos (sin malla): hablar y enojo."""
    if True:
        for clave, f in EXTRA_ADMIN.items():
            a2, m2, n2 = importar(os.path.join(ORIGEN, f))
            acc = a2.animation_data.action
            a2.animation_data.action = None
            nla(arm, acc, f'{nombre}__{clave}')
            for o in n2: bpy.data.objects.remove(o)


for nombre, (archivo, (x, y), giro, alto) in PERSONAJES.items():
    arm, mallas, nuevos = importar(os.path.join(ORIGEN, archivo))
    if nombre == 'NPC_Admin_MalGenio': crear_boca(mallas)
    accion = arm.animation_data.action if arm.animation_data else None
    # medir en el cuadro 0 (pose de reposo) y escalar a la altura del NPC anterior
    sc.frame_set(0)
    h, zmin = altura(mallas)
    k = alto / h
    arm.scale = [s * k for s in arm.scale]
    arm.location = (x, y, 0)
    arm.rotation_euler = (arm.rotation_euler.x, arm.rotation_euler.y, math.radians(giro))
    bpy.context.view_layer.update()
    h2, zmin2 = altura(mallas)
    arm.location.z -= zmin2 - 0.004   # suelas apenas sobre el piso (evita parpadeo)
    arm.name = nombre
    quitar_pies(mallas)
    for i, m in enumerate(mallas):
        corregir_udim(m)
        original = m.name
        m.name = f'{nombre}_malla{i}'
        # la piel y los zapatos se reducen menos: si no, los pies atraviesan los zapatos
        if m.data.shape_keys: continue   # la cara de don Carlos no se reduce (tiene la forma «boca»)
        d = m.modifiers.new('reducir', 'DECIMATE'); d.ratio = 0.6 if any(k in original.lower() for k in ('body', 'shoe', 'sneaker', 'boot')) else DECIMAR
        bpy.context.view_layer.objects.active = m
        # el decimado va antes de la armadura
        while m.modifiers.find('reducir') > 0:
            bpy.ops.object.modifier_move_up(modifier='reducir')
        bpy.ops.object.modifier_apply(modifier='reducir')
    # quitar vacíos sueltos que trae el FBX
    for o in nuevos:
        if o.type not in ('ARMATURE', 'MESH'):
            bpy.data.objects.remove(o)
    if accion:
        arm.animation_data.action = None
        nla(arm, accion, f'{nombre}__reposo')
    if nombre == 'NPC_Admin_MalGenio':
        agregar_extras_admin(arm, nombre)
    a_metros(arm, mallas)
    al_origen(arm, nombre, mallas)
    print('ok', nombre, round(h, 3), '->', alto)



# texturas: reducir y dejar solo color y normales (lo especular/brillo no aporta en la web)
for img in bpy.data.images:
    if img.size[0] > TEX:
        f = TEX / max(img.size)
        img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
for mat in bpy.data.materials:
    if not mat.node_tree: continue
    p = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not p: continue
    for nombre_in in ('Specular IOR Level', 'Roughness', 'Metallic', 'Normal'):
        e = p.inputs.get(nombre_in)
        if e and e.is_linked:
            for l in list(e.links): mat.node_tree.links.remove(l)
    if p.inputs.get('Roughness'): p.inputs['Roughness'].default_value = 0.75
    if p.inputs.get('Metallic'): p.inputs['Metallic'].default_value = 0.0
    if p.inputs.get('Specular IOR Level'): p.inputs['Specular IOR Level'].default_value = 0.3

# huesos de dedos y terminales fuera no; se dejan para que la animación se vea completa
bpy.ops.export_scene.gltf(filepath=SALIDA, export_format='GLB', export_animation_mode='NLA_TRACKS',
                          export_image_format='WEBP', export_image_quality=80, export_apply=False,
                          export_yup=True, export_skins=True, export_def_bones=True, export_force_sampling=True, export_frame_step=2,
                          export_optimize_animation_size=True, export_animations=True, export_extras=True)
print('GLB', SALIDA, os.path.getsize(SALIDA) // 1024, 'KB')
