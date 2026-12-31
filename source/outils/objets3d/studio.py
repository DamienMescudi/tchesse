# Les images de l'appli : charge les maillages, pose lumière et matière, rend. Dans ce dossier, avec Blender 4.5 :
#   python pieces.py ; python cavalier.py                       les maillages, dans mesh/
#   blender -b -P studio.py -- <famille> <noms,séparés,par,virgules>     les rendus, dans out/
#   python art.py ../../src/art 'o-*'                           les images de l'appli
# familles : heros, fil, tuile (objectifs), rang, icone (onglets), motif (panneaux), joker (torche)
import bpy,sys,math,os
from mathutils import Vector
ARG=sys.argv[sys.argv.index('--')+1:]
D=os.path.dirname(os.path.abspath(__file__))
def propre():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
    for d in p.devices:d.use=d.type=='OPTIX'
    s.cycles.device='GPU';s.cycles.use_denoising=True;s.cycles.max_bounces=8
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - High Contrast'
    s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1)
    return s
def chrome(nom='chrome',base=.62,rug=.13,grain=0.):
    m=bpy.data.materials.new(nom);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(base,base,base*1.02,1);b.inputs['Metallic'].default_value=1;b.inputs['Roughness'].default_value=rug
    if grain:
        n=m.node_tree.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=9;n.inputs['Detail'].default_value=8
        u=m.node_tree.nodes.new('ShaderNodeBump');u.inputs['Strength'].default_value=grain;u.inputs['Distance'].default_value=.4
        g=m.node_tree.nodes.new('ShaderNodeTexCoord');m.node_tree.links.new(g.outputs['Object'],n.inputs['Vector'])
        m.node_tree.links.new(n.outputs['Fac'],u.inputs['Height']);m.node_tree.links.new(u.outputs['Normal'],b.inputs['Normal'])
    return m
def ply(n):
    bpy.ops.wm.ply_import(filepath=f'{D}/mesh/{n}.ply');o=bpy.context.selected_objects[0];o.name=n
    bpy.ops.object.shade_smooth()
    if n!='tete': bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    return o
def cube(cx,cy,cz,sx,sy,sz,rz=0,b=0,m=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(cx,cy,cz),rotation=(0,0,rz));o=bpy.context.object;o.scale=(sx,sy,sz)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if b:
        x=o.modifiers.new('b','BEVEL');x.width=b;x.segments=4
        bpy.ops.object.modifier_apply(modifier='b')
    return o
def coupe(o,c):
    x=o.modifiers.new('c','BOOLEAN');x.operation='DIFFERENCE';x.object=c;x.solver='EXACT'
    bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier='c');bpy.data.objects.remove(c)
def piece(n,m,loc=(0,0,0),rz=0,s=1.,rx=0,ry=0):
    if n=='cavalier':
        os_=[ply('socle'),ply('tete')]
        for o in os_:
            for v in o.data.vertices: v.co.z*=.95
    elif n=='tour':
        o=ply('tour')
        for k in range(3): coupe(o,cube(0,0,67.2,40,4.6,7.4,k*math.pi/3+math.pi/6))
        os_=[o]
    elif n=='fou':
        o=ply('fou');c=cube(6.2,0,73.5,13,30,1.7);c.rotation_euler=(0,math.radians(-52),0);bpy.context.view_layer.update();coupe(o,c);os_=[o]
    elif n=='dame':
        o=ply('dame')
        for k in range(9):
            a=k*2*math.pi/9;bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=3.1,location=(13.6*math.cos(a),13.6*math.sin(a),95.6));coupe(o,bpy.context.object)
        os_=[o]
    elif n=='roi':
        o=ply('roi');os_=[o,cube(0,0,110,3.2,3.2,13,0,.7),cube(0,0,111.4,10.4,3.2,3.4,0,.7)]
        for c in os_[1:]:
            bpy.context.view_layer.objects.active=c;bpy.ops.object.select_all(action='DESELECT');c.select_set(True);bpy.ops.object.shade_smooth();bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    else: os_=[ply(n)]
    e=bpy.data.objects.new(n,None);bpy.context.collection.objects.link(e)
    for o in os_:
        o.data.materials.clear();o.data.materials.append(m);o.parent=e
    e.location=loc;e.rotation_euler=(rx,ry,rz);e.scale=(s,s,s);return e
def lampe(loc,vise,w,h,e,c=(1,1,1)):
    l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.size=w;l.size_y=h;l.energy=e;l.color=c
    o=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(vise)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def camera(loc,vise,f=85,ortho=None):
    c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(vise)-Vector(loc)).to_track_quat('-Z','Y').to_euler();c.lens=f;c.clip_end=5000
    if ortho:c.type='ORTHO';c.ortho_scale=ortho
    bpy.context.scene.camera=o;return o
def eclairage(k=1.,ciel=.012):
    # bande dure à droite et à gauche, grand réflecteur doux de face, filet derrière, sol à peine gris
    lampe((-170,10,80),(0,0,55),22,210,620000*k)
    lampe((165,70,110),(0,0,55),30,210,780000*k)
    lampe((-90,-260,120),(0,0,50),150,120,150000*k)
    lampe((70,-240,-20),(0,0,40),160,10,60000*k)
    lampe((0,90,230),(0,0,60),90,40,240000*k)
    n=bpy.context.scene.world.node_tree;n.nodes['Background'].inputs[0].default_value=(ciel,ciel*1.05,ciel*1.15,1)
def rend(n,w,h,sp):
    s=bpy.context.scene;s.render.resolution_x=w;s.render.resolution_y=h;s.cycles.samples=sp
    s.render.filepath=f'{D}/out/{n}.png';bpy.ops.render.render(write_still=True)

import json,bmesh
G=math.radians;SC=bpy.context.scene if False else None
HT=dict(pion=60,cavalier=94,fou=90.4,tour=69,dame=106,roi=117)
RZ=dict(pion=20,cavalier=-14,fou=35,tour=10,dame=12,roi=0)
def mat(nom,c,met,rug,coat=0):
    m=bpy.data.materials.new(nom);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(c,c,c*1.03,1);b.inputs['Metallic'].default_value=met;b.inputs['Roughness'].default_value=rug;b.inputs['Coat Weight'].default_value=coat;return m
def fil_mat():
    m=bpy.data.materials.new('fil');m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;n.clear()
    g=n.new('ShaderNodeNewGeometry');s=n.new('ShaderNodeSeparateXYZ');r=n.new('ShaderNodeMapRange');e=n.new('ShaderNodeEmission');o=n.new('ShaderNodeOutputMaterial')
    r.inputs['From Min'].default_value=-9;r.inputs['From Max'].default_value=6;r.inputs['To Min'].default_value=1.;r.inputs['To Max'].default_value=.10
    l.new(g.outputs['Position'],s.inputs[0]);l.new(s.outputs['Y'],r.inputs[0]);l.new(r.outputs[0],e.inputs['Strength']);l.new(e.outputs[0],o.inputs[0]);return m
def fil(n,rz,ep=.16,loc=(0,0,0)):
    P=json.load(open(D+'/mesh/profils.json'));obs=[];m=fil_mat()
    def rev(q,N=36):
        v=[(r*math.cos(2*math.pi*k/N),r*math.sin(2*math.pi*k/N),z) for r,z in q for k in range(N)]
        f=[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(q)-1) for k in range(N)]
        me=bpy.data.meshes.new('f');me.from_pydata(v,[],f);o=bpy.data.objects.new('f',me);bpy.context.collection.objects.link(o);return o
    if n=='cavalier':
        o=rev(P['socle'])
        t=ply('tete');bpy.context.view_layer.objects.active=t
        x=t.modifiers.new('d','DECIMATE');x.ratio=.12;bpy.ops.object.modifier_apply(modifier='d')
        bpy.ops.object.quadriflow_remesh(target_faces=2300,use_preserve_sharp=False,use_preserve_boundary=False)
        for q in (o,t):
            for v in q.data.vertices: v.co.z*=.95
        obs=[o,t]
    else: obs=[rev(P[n])]
    if n=='roi':
        for a in ((0,0,110,3.2,3.2,13),(0,0,111.4,10.4,3.2,3.4)): c=cube(*a);bpy.context.view_layer.objects.active=c;c.select_set(True);bpy.ops.object.transform_apply(location=True,scale=True);obs.append(c)
    for o in obs:
        w=o.modifiers.new('w','WIREFRAME');w.thickness=ep;w.use_even_offset=False
        o.data.materials.clear();o.data.materials.append(m);o.rotation_euler=(0,0,rz);o.location=loc
    return obs
def cadre(h,w_h,bas=30,dist=430,dz=0):   # caméra basse, cadrée sur la hauteur de la pièce
    c=camera((0,-dist,bas),(0,0,h*.49+dz),85);c.data.sensor_fit='VERTICAL'
    c.data.sensor_height=85*(h*1.16)/dist;return c
def sol(r=.18):
    bpy.ops.mesh.primitive_plane_add(size=4000);o=bpy.context.object;o.data.materials.append(mat('sol',.012,0,r));bpy.context.scene.render.film_transparent=False
def tranche(e,z0,z1,dx):
    for o in e.children:
        b=bmesh.new();b.from_mesh(o.data)
        for z,nz in ((z0,-1),(z1,1)): 
            g=b.verts[:]+b.edges[:]+b.faces[:];r=bmesh.ops.bisect_plane(b,geom=g,plane_co=(0,0,z),plane_no=(0,0,nz),clear_outer=True)
            ed=[x for x in r['geom_cut'] if isinstance(x,bmesh.types.BMEdge)]
            if ed: bmesh.ops.holes_fill(b,edges=ed)
        b.to_mesh(o.data);b.free()
    e.location.x+=dx
def lisse(q,n=4):
    for _ in range(n):
        p=[q[0]]
        for a,b in zip(q,q[1:]): p+=[(a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25),(a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75)]
        q=p+[q[-1]]
    o=[q[0]]
    for p in q[1:]:
        if math.hypot(p[0]-o[-1][0],p[1]-o[-1][1])>.03:o.append(p)
    return o
def tourne(q,m,loc,rot=(0,0,0),N=144,ferme=False):
    q=lisse(q);v=[(r*math.cos(2*math.pi*k/N),r*math.sin(2*math.pi*k/N),z) for r,z in q for k in range(N)]
    f=[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(q)-1) for k in range(N)]
    me=bpy.data.meshes.new('l');me.from_pydata(v,[],f);me.validate();o=bpy.data.objects.new('l',me);bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=.001);bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth();bpy.ops.object.shade_auto_smooth(angle=G(38));o.data.materials.append(m);o.location=loc;o.rotation_euler=rot;return o
def aiguille(L,w,tail,loc,ang,m,h=.7):
    v=[(0,-tail,0),(-w,0,0),(0,L,0),(w,0,0),(0,-tail*.3,h),(0,L*.86,h*.5)]
    f=[(0,1,4),(1,2,5,4),(2,3,5),(3,0,4),(3,4,5),(0,3,2,1)]
    me=bpy.data.meshes.new('a');me.from_pydata(v,[],f);o=bpy.data.objects.new('a',me);bpy.context.collection.objects.link(o)
    o.data.materials.append(m);o.location=loc;o.rotation_euler=(G(90),ang,0);return o
def pendule(A,N):
    e=bpy.data.objects.new('pendule',None);bpy.context.collection.objects.link(e);avant=set(bpy.data.objects)
    mate=mat('mate',.012,0,.42);cad=mat('cad',.93,.0,.32);acier=mat('acier',.55,1,.34);F=(G(90),0,0);Zc=36
    c=cube(0,0,Zc,104,36,52,0,3.2);coupe(c,cube(0,-18,Zc,95,5,43,0,.8));c.data.materials.append(N)
    p=cube(0,-15.2,Zc,96,1,44);p.data.materials.append(mate)
    for z,h,l,d in ((9.2,3.6,110,42),(62.6,3.2,110,42),(65,1.8,100,32)):
        q=cube(0,0,z,l,d,h,0,1.1);q.data.materials.append(A)
    for q in (-46,46):                                             # pieds tournés
        for y in (-14,14): tourne([(0,0),(0,0),(4.6,0),(5.6,.9),(5.8,2.4),(4.6,3.8),(3.4,4.6),(4.6,5.8),(4.8,7.6),(0,7.8)],A,(q,y,0))
    for s in (-1,1):
        x=s*24
        tourne([(17.3,0),(17.3,0),(17.3,2.2),(17.3,2.2),(17.9,3.9),(19.1,4.6),(20.4,4.1),(20.9,3.0),(20.9,3.0),(21.9,2.6),(22.4,1.5),(22.4,0),(22.4,0)],A,(x,-15.4,Zc),F)
        tourne([(0,1.55),(9,1.35),(17.4,.9),(17.4,.9),(17.4,0)],cad,(x,-15.4,Zc),F)
        tourne([(15.55,1.12),(15.55,1.12),(15.55,1.34),(15.55,1.34),(15.8,1.34),(15.8,1.34),(15.8,1.1)],mate,(x,-15.4,Zc),F,96)
        for k in range(60):
            a=k*math.pi/30;gros=k%5==0;l=3.1 if gros else 1.3;w=(1.25 if k%15==0 else .8) if gros else .26;r=15.0-l/2
            q=cube(x+r*math.sin(a),-16.75,Zc+r*math.cos(a),w,.35,l);q.rotation_euler=(0,a,0);q.data.materials.append(mate)
        # le drapeau, accroché à son pivot, prêt à tomber à midi
        me=bpy.data.meshes.new('d');me.from_pydata([(-5.6,-.5,10.9),(-.5,-.5,11.9),(-.9,-.5,9.9),(-5.6,.0,10.9),(-.5,.0,11.9),(-.9,.0,9.9)],[],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)]);d=bpy.data.objects.new('d',me);bpy.context.collection.objects.link(d);d.location=(x,-17.2,Zc);d.data.materials.append(mate)
        tourne([(.95,0),(.95,0),(.95,.7),(.7,1.1),(0,1.2)],A,(x-.75,-17.5,Zc+10.9),F,40)
        h,m=((G(304),G(54)) if s<0 else (G(209),G(348)))
        aiguille(9.2,1.35,2.6,(x,-17.3,Zc),h,mate);aiguille(13.6,.95,3.4,(x,-17.9,Zc),m,mate)
        tourne([(1.9,0),(1.9,0),(1.9,.7),(1.5,1.3),(0,1.5)],A,(x,-17.6,Zc),F,64)
        H=2.2 if s<0 else 8.4                                         # un poussoir enfoncé, l'autre levé
        tourne([(7.4,0),(7.4,0),(7.4,.9),(6.6,1.7),(5.0,2.0),(5.0,2.0),(5.0,3.0),(4.0,3.4),(4.0,3.4)],A,(x,0,65.9))
        tourne([(3.2,0),(3.2,0),(3.2,H+2.4),(3.2,H+2.4),(6.4,H+2.9),(7.3,H+3.8),(7.4,H+5.6),(6.6,H+7.1),(3.4,H+7.8),(0,H+7.9)],A,(x,0,65.9))
    tourne([(3.0,0),(3.0,0),(3.0,.8),(2.2,1.5),(0,1.7)],A,(0,-15.4,Zc+13),F,64);tourne([(3.0,0),(3.0,0),(3.0,.8),(2.2,1.5),(0,1.7)],A,(0,-15.4,Zc-13),F,64)
    for z in (Zc+13,Zc-13):
        q=cube(0,-17.1,z,3.4,.4,.5);q.rotation_euler=(0,G(28),0);q.data.materials.append(mate)
    for o in set(bpy.data.objects)-avant: o.parent=e
    e.rotation_euler=(0,0,G(15));return e
def tube(pts,r,m,ferme=False):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=10;c.use_fill_caps=True
    s=c.splines.new('POLY');s.points.add(len(pts)-1);s.use_cyclic_u=ferme
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_smooth=True;o=bpy.data.objects.new('t',c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def boule(r,loc,m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=64,ring_count=32,location=loc);o=bpy.context.object;bpy.ops.object.shade_smooth();o.data.materials.append(m);return o
def objet(n):
    A=chrome(base=.78,rug=.15);N=mat('noir',.03,0,.2,1.)
    e=bpy.data.objects.new('objet',None);bpy.context.collection.objects.link(e);avant=set(bpy.data.objects)
    if n=='torche':
        corps=[(0,0),(0,0),(8,0),(9.4,.9),(9.6,3),(9.6,8),(9.6,8),(8.5,8.6),(8.5,8.6),(8.5,40),(8.5,40),(9.4,40.6),(9.4,43),(9.4,43),(8.7,43.6),(8.7,46),(11.5,52),(16.6,57),(17.6,59),(17.6,70),(17.6,70),(16.9,71.4),(15.6,71.6),(15.2,70.8),(14.4,64),(8,60),(0,59)]
        o=tourne(corps,A,(0,0,0));L=mat('l',.9,0,.1)
        for k in range(26):                                          # moletage du manche
            a=k*2*math.pi/26;q=cube(8.5*math.cos(a),8.5*math.sin(a),24.5,1.0,1.0,26,0,.35);q.rotation_euler=(0,0,a);q.data.materials.append(N)
        q=cube(0,-9.6,48.5,4.6,3.4,7.5,0,1.2);q.data.materials.append(N)
        em=bpy.data.materials.new('em');em.use_nodes=True;nn=em.node_tree.nodes;b=nn['Principled BSDF'];b.inputs['Emission Color'].default_value=(1,1,1,1);b.inputs['Emission Strength'].default_value=9
        tourne([(0,0),(0,0),(14.6,0),(14.6,.4),(0,1.4)],em,(0,0,68.6))
        # le faisceau : une lumière qui s'éteint avec la distance
        f=bpy.data.materials.new('fx');f.use_nodes=True;nn=f.node_tree.nodes;l=f.node_tree.links;nn.clear()
        co=nn.new('ShaderNodeTexCoord');se=nn.new('ShaderNodeSeparateXYZ');mr=nn.new('ShaderNodeMapRange');em2=nn.new('ShaderNodeEmission');tr=nn.new('ShaderNodeBsdfTransparent');mx=nn.new('ShaderNodeMixShader');ou=nn.new('ShaderNodeOutputMaterial');lw=nn.new('ShaderNodeLayerWeight');mu=nn.new('ShaderNodeMath');mu.operation='MULTIPLY';iv=nn.new('ShaderNodeMath');iv.operation='SUBTRACT';iv.inputs[0].default_value=1
        mr.inputs['From Min'].default_value=72;mr.inputs['From Max'].default_value=122;mr.inputs['To Min'].default_value=.42;mr.inputs['To Max'].default_value=0
        lw.inputs['Blend'].default_value=.35;l.new(co.outputs['Object'],se.inputs[0]);l.new(se.outputs['Z'],mr.inputs[0]);l.new(lw.outputs['Facing'],iv.inputs[1]);l.new(mr.outputs[0],mu.inputs[0]);l.new(iv.outputs[0],mu.inputs[1]);l.new(mu.outputs[0],mx.inputs[0]);l.new(tr.outputs[0],mx.inputs[1]);l.new(em2.outputs[0],mx.inputs[2]);l.new(mx.outputs[0],ou.inputs[0]);em2.inputs['Strength'].default_value=1.5
        c=tourne([(15,72),(15,72),(34,122),(34,122)],f,(0,0,0));c.visible_shadow=False;c.visible_glossy=False
        h=100
    elif n=='bouclier':
        Hh=78;NU,NV=72,96;V=[];F=[]
        def w(v): return 31*(1-.05*math.sin(math.pi*min(v/.45,1))) if v<.45 else 31*max(0,1-((v-.45)/.55)**2.15)**.62
        def pt(u,v,k=0): 
            W=w(v);x=u*W;z=Hh*(1-v)+ (3.4*(1-abs(u))**1.4 if v<.02 else 3.4*(1-abs(u))**1.4*max(0,1-v*6));y=-(11*(1-(x/33)**2)*(1-.35*v))-3.2*math.exp(-(x/2.4)**2)
            return (x,y+k,z)
        for j in range(NV+1):
            for i in range(NU+1): V.append(pt(i/NU*2-1,min(j/NV,.9985)))
        F=[(j*(NU+1)+i,(j+1)*(NU+1)+i,(j+1)*(NU+1)+i+1,j*(NU+1)+i+1) for j in range(NV) for i in range(NU)]
        me=bpy.data.meshes.new('b');me.from_pydata(V,[],F);o=bpy.data.objects.new('b',me);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
        bpy.ops.object.shade_smooth();x=o.modifiers.new('s','SOLIDIFY');x.thickness=2.4;x.offset=1;o.data.materials.append(A)
        bord=[pt(-1,v/60*.9985) for v in range(61)]+[pt(1,v/60*.9985) for v in range(60,-1,-1)]+[pt(1-i/20,0) for i in range(1,40)]
        tube([(a,b-.6,c) for a,b,c in bord],2.5,A,True)
        dedans=[(a*.80,b-1.0-(1-abs(a)/33)*1.2,Hh*.5+(c-Hh*.5)*.80) for a,b,c in bord]
        dedans=[(a,-(11*(1-(a/33)**2)*(1-.35*(1-c/Hh)))-3.2*math.exp(-(a/2.4)**2)-.5,c) for a,b,c in dedans]
        tube(dedans,.7,N,True)
        h=Hh+4
    else:
        n_=5;Hc=30;V=[];NU,NV=360,28
        def haut(a): 
            k=(a*n_/(2*math.pi))%1;t=abs(k-.5)*2;return Hc*(.42+.58*t**1.25)
        for j in range(NV+1):
            for i in range(NU):
                a=2*math.pi*i/NU;z=haut(a)*j/NV;r=24+9.5*(z/Hc)**1.6;V.append((r*math.cos(a),r*math.sin(a),z+7))
        F=[(j*NU+i,j*NU+(i+1)%NU,(j+1)*NU+(i+1)%NU,(j+1)*NU+i) for j in range(NV) for i in range(NU)]
        me=bpy.data.meshes.new('c');me.from_pydata(V,[],F);o=bpy.data.objects.new('c',me);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
        bpy.ops.object.shade_smooth();x=o.modifiers.new('s','SOLIDIFY');x.thickness=1.5;x.offset=0;o.data.materials.append(A)
        tourne([(22.2,0),(22.2,0),(25.6,0),(26.6,1),(26.4,2.6),(24.8,3.4),(24.8,3.4),(24.8,8.4),(24.8,8.4),(26.2,9.2),(26.4,10.6),(25.2,11.6),(22.2,11.6),(22.2,11.6),(22.2,0),(22.2,0)],A,(0,0,0),N=240)
        for k in range(n_):
            a=2*math.pi*k/n_;boule(3.7,(33.6*math.cos(a),33.6*math.sin(a),Hc+9.2),A)
        for k in range(20):
            a=2*math.pi*k/20;boule(1.25,(24.9*math.cos(a),24.9*math.sin(a),5.9),N)
        h=Hc+13
    for o in set(bpy.data.objects)-avant: o.parent=e
    return e,h
def mat_rang(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;b=N['Principled BSDF'];b.inputs['Metallic'].default_value=1
    C=dict(fer=((.17,.165,.16),.58),bronze=((.50,.215,.085),.27),argent=((.88,.89,.92),.19),platine=((.70,.93,.95),.16),diamant=((.27,.56,1.),.05),master=((.5,.3,.7),.12),grandmaster=((.8,.6,.4),.10))
    C['or']=((1.,.60,.17),.15)
    c,r=C[n];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r
    g=N.new('ShaderNodeNewGeometry')
    if n in('fer','bronze'):                                          # le grain de la fonte, la patine du bronze
        z=N.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=.55 if n=='fer' else .11;z.inputs['Detail'].default_value=8;L.new(g.outputs['Position'],z.inputs['Vector'])
        k=N.new('ShaderNodeMapRange');k.inputs['From Min'].default_value=.3;k.inputs['From Max'].default_value=.7;k.inputs['To Min'].default_value=r*.62;k.inputs['To Max'].default_value=r*1.35;L.new(z.outputs['Fac'],k.inputs[0]);L.new(k.outputs[0],b.inputs['Roughness'])
        if n=='fer':
            u=N.new('ShaderNodeBump');u.inputs['Strength'].default_value=.32;u.inputs['Distance'].default_value=.7;L.new(z.outputs['Fac'],u.inputs['Height']);L.new(u.outputs[0],b.inputs['Normal'])
    if n in('master','grandmaster'):                                  # l'acier chauffé : la teinte monte avec la hauteur
        s=N.new('ShaderNodeSeparateXYZ');L.new(g.outputs['Position'],s.inputs[0]);z=N.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=.035;L.new(g.outputs['Position'],z.inputs['Vector'])
        a=N.new('ShaderNodeMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=34;L.new(z.outputs['Fac'],a.inputs[0]);L.new(s.outputs['Z'],a.inputs[2])
        k=N.new('ShaderNodeMapRange');k.inputs['From Min'].default_value=12;k.inputs['From Max'].default_value=132;L.new(a.outputs[0],k.inputs[0]);q=N.new('ShaderNodeValToRGB');L.new(k.outputs[0],q.inputs[0]);L.new(q.outputs[0],b.inputs['Base Color'])
        T=[(0,(.24,.10,.42)),(.45,(.50,.20,.62)),(.75,(.16,.26,.86)),(1,(.30,.68,1.))] if n=='master' else [(0,(1.,.72,.34)),(.22,(1.,.40,.16)),(.42,(.78,.18,.34)),(.62,(.36,.16,.70)),(.80,(.12,.32,.95)),(1,(.50,.86,1.))]
        e=q.color_ramp.elements;e[0].position,e[0].color=T[0][0],(*T[0][1],1);e[1].position,e[1].color=T[-1][0],(*T[-1][1],1)
        for p,co in T[1:-1]: x=e.new(p);x.color=(*co,1)
    return m
RANGS=dict(fer=['pion'],bronze=['cavalier'],argent=['fou'],platine=['dame'],diamant=['roi'],master=['dame','roi'],grandmaster=['dame','cavalier','roi']);RANGS['or']=['tour']
def gemme(m,N=14):                                                  # le roi taillé comme une pierre : anneaux décalés, facettes planes
    q=[tuple(p) for p in json.load(open(D+'/mesh/profils.json'))['roi']]
    def rdp(p,e):
        a,b=p[0],p[-1];l=math.hypot(b[0]-a[0],b[1]-a[1]) or 1;d=[abs((b[0]-a[0])*(a[1]-c[1])-(a[0]-c[0])*(b[1]-a[1]))/l for c in p];k=max(range(len(p)),key=d.__getitem__)
        return rdp(p[:k+1],e)[:-1]+rdp(p[k:],e) if d[k]>e and 0<k<len(p)-1 else [a,b]
    r=rdp(q,.75);o=[r[0]]
    for a,b in zip(r,r[1:]):                                          # pas de facette plus longue que 9
        k=max(1,round(math.hypot(b[0]-a[0],b[1]-a[1])/9));o+=[(a[0]+(b[0]-a[0])*u/k,a[1]+(b[1]-a[1])*u/k) for u in range(1,k+1)]
    v=[(max(R,.01)*math.cos(2*math.pi*(k+.5*(i%2))/N),max(R,.01)*math.sin(2*math.pi*(k+.5*(i%2))/N),z) for i,(R,z) in enumerate(o) for k in range(N)];f=[]
    for i in range(len(o)-1):
        for k in range(N):
            a,b,c,d=i*N+k,i*N+(k+1)%N,(i+1)*N+k,(i+1)*N+(k+1)%N
            f+=[(a,b,c),(b,d,c)] if i%2==0 else [(a,b,d),(a,d,c)]
    me=bpy.data.meshes.new('g');me.from_pydata(v,[],f);g=bpy.data.objects.new('g',me);bpy.context.collection.objects.link(g);g.data.materials.append(m)
    for c in (cube(0,0,110,3.6,3.6,13,0,.9),cube(0,0,111.4,10.8,3.6,3.8,0,.9)): c.data.materials.append(m)
def ciel(e,force,seuil):                                             # des éclats de lumière tout autour, que les facettes attrapent
    w=bpy.context.scene.world;w.use_nodes=True;N=w.node_tree.nodes;L=w.node_tree.links;b=N['Background']
    c=N.new('ShaderNodeTexCoord');v=N.new('ShaderNodeTexVoronoi');v.inputs['Scale'].default_value=e;s=N.new('ShaderNodeSeparateColor');r=N.new('ShaderNodeMapRange');r.inputs['From Min'].default_value=seuil;r.inputs['From Max'].default_value=1;r.inputs['To Min'].default_value=.02;r.inputs['To Max'].default_value=force
    L.new(c.outputs['Generated'],v.inputs['Vector']);L.new(v.outputs['Color'],s.inputs[0]);L.new(s.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Strength']);b.inputs['Color'].default_value=(.86,.94,1,1)
def rang(n):
    P=RANGS[n];m=mat_rang(n);avant=set(bpy.data.objects)
    if n=='diamant': gemme(m);H=HT['roi']
    elif len(P)==1: piece(P[0],m,rz=G(RZ[P[0]]));H=HT[P[0]]
    elif len(P)==2: piece('dame',m,loc=(-24,-6,0),rz=G(RZ['dame']));piece('roi',m,loc=(22,16,0),rz=G(RZ['roi']));H=HT['roi']
    else: piece('dame',m,loc=(-39,16,0),rz=G(RZ['dame']));piece('cavalier',m,loc=(39,10,0),rz=G(RZ['cavalier']));piece('roi',m,loc=(0,-12,0),rz=G(RZ['roi']));H=HT['roi']
    return H
def decoupe(contours,ep,b,m):                                         # une forme plate, épaisse, aux arêtes adoucies, debout face à la caméra
    c=bpy.data.curves.new('c','CURVE');c.dimensions='2D';c.fill_mode='BOTH';c.extrude=ep/2-b;c.bevel_depth=b;c.bevel_resolution=5
    for P in contours:
        s=c.splines.new('POLY');s.points.add(len(P)-1);s.use_cyclic_u=True
        for i,(x,z) in enumerate(P): s.points[i].co=(x,z,0,1)
    o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.rotation_euler=(G(90),0,0);bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.convert(target='MESH');bpy.ops.object.transform_apply(rotation=True);bpy.ops.object.shade_smooth();bpy.ops.object.shade_auto_smooth(angle=G(32));o.data.materials.clear();o.data.materials.append(m);return o
def arc(cx,cz,r,a,b,n=28): return [(cx+r*math.cos(G(a+(b-a)*i/n)),cz+r*math.sin(G(a+(b-a)*i/n))) for i in range(n+1)]
def rond(P,r,n=6):                                                    # arrondit les coins d'un contour
    o=[]
    for i in range(len(P)):
        a,b,c=P[i-1],P[i],P[(i+1)%len(P)];d1=math.dist(a,b);d2=math.dist(b,c);k=min(r,d1*.45,d2*.45)
        p=(b[0]+(a[0]-b[0])*k/d1,b[1]+(a[1]-b[1])*k/d1);q=(b[0]+(c[0]-b[0])*k/d2,b[1]+(c[1]-b[1])*k/d2)
        for j in range(n+1): u=j/n;o.append(((1-u)**2*p[0]+2*u*(1-u)*b[0]+u*u*q[0],(1-u)**2*p[1]+2*u*(1-u)*b[1]+u*u*q[1]))
    return o
def icone(n):
    A=mat('satin',.84,1,.2);nn=A.node_tree.nodes;ll=A.node_tree.links;ge=nn.new('ShaderNodeNewGeometry');dp=nn.new('ShaderNodeVectorMath');dp.operation='DOT_PRODUCT';dp.inputs[1].default_value=(-.34,0,.94)
    mr=nn.new('ShaderNodeMapRange');b0,b1=dict(accueil=(4,50),analyse=(-48,26),puzzles=(-26,30),succes=(-16,62),labo=(-10,66),reglages=(-28,28),jouer=(-34,36)).get(n,(-24,28));mr.inputs['From Min'].default_value=b0;mr.inputs['From Max'].default_value=b1;cr=nn.new('ShaderNodeValToRGB')
    k0,k1=cr.color_ramp.elements;k0.color=(.30,.32,.36,1);k1.color=(1,1,1,1);k=cr.color_ramp.elements.new(.55);k.color=(.66,.68,.72,1);ll.new(ge.outputs['Position'],dp.inputs[0]);ll.new(dp.outputs['Value'],mr.inputs[0]);ll.new(mr.outputs[0],cr.inputs[0]);ll.new(cr.outputs[0],nn['Principled BSDF'].inputs['Base Color'])
    N=mat('noir',.02,0,.12,1.);e=bpy.data.objects.new('i',None);bpy.context.collection.objects.link(e);avant=set(bpy.data.objects);R=(0,0,G(-26))
    if n=='accueil':
        decoupe([rond([(-25,0),(-8,0),(-8,19),(8,19),(8,0),(25,0),(25,27),(34,27),(0,57),(-34,27),(-25,27)],2.6)],20,2.6,A);q=cube(0,4,9,17,6,19,0,.3);q.data.materials.append(N)
    elif n=='analyse':
        tube([(24*math.cos(2*math.pi*i/90),0,24*math.sin(2*math.pi*i/90)) for i in range(90)],4.8,A,True);q=tourne([(0,0),(0,0),(22,0),(22,.6),(12,2.4),(0,3)],N,(0,1.2,0),(G(90),0,0),96)
        tourne([(0,26),(0,26),(4.2,26),(4.2,33),(4.2,33),(6.6,34),(7,36),(7,60),(7,60),(6,62.4),(0,63)],A,(0,0,0),(0,G(135),0),64);R=(0,0,G(-20))
    elif n=='puzzles':
        S,r,d=46,9.4,7.2;w=math.sqrt(r*r-d*d);t=math.degrees(math.atan2(d,w));h=S/2
        haut_=[(-h,h)]+arc(0,h+d,r,180+t,-t)+[(h,h)];droite=arc(h+d,0,r,90+t,-90-t);bas=arc(0,-h+d,r,-t,180+t);gauche=arc(-h+d,0,r,-90-t,90+t)
        decoupe([haut_+droite+[(h,-h)]+bas+[(-h,-h)]+gauche],19,2.6,A);R=(0,G(-9),G(-26))
    elif n=='succes':
        tourne([(0,0),(0,0),(18,0),(19,1),(19,7),(19,7),(17.6,8.2),(12,8.6),(12,8.6),(11,13),(5.4,15.5),(4,20),(4,23),(7,26),(17,32),(23,43),(25,60),(25,60),(27.2,60.6),(27.6,62.4),(26.6,64),(24,64),(24,64),(22,46),(14,34),(0,31)],A,(0,0,0))
        for s in(-1,1): tube([(s*x,0,z) for x,z in lisse([(24,57),(33,59),(39,54),(37,44),(29,36),(19,35)],3)],2.9,A)
        R=(0,0,G(-24))
    elif n=='labo':                                                   # une fiole, et deux bulles qui s'en échappent
        tourne([(0,0),(0,0),(21,0),(25.5,1.6),(27,5),(25.5,9.5),(9.6,37),(8,42),(8,53),(8,53),(11,53.6),(12,56),(11,58.4),(7.4,59),(5.6,57),(5.6,46),(0,44)],A,(0,0,0))
        boule(4.4,(3.4,0,68),A);boule(2.9,(-3.6,0,77),A);R=(0,G(8),G(-20))
    elif n=='jouer':                                                  # deux épées croisées
        for k in(-1,1):
            L=[rond([(-5.4,-14),(5.4,-14),(5.4,40),(0,51),(-5.4,40)],1.2)],[rond([(-15,-21),(15,-21),(15,-14),(-15,-14)],3)],[rond([(-4,-37),(4,-37),(4,-20),(-4,-20)],1.6)]
            for P in L:
                o=decoupe(P,9 if P is not L[1] else 12,2.2,A);o.rotation_euler=(0,G(43*k),0);o.location.y=5.2*k
            boule(6.4,(-41*math.sin(G(43*k)),5.2*k,-41*math.cos(G(43*k))),A)
        R=(0,0,G(-20))
    elif n=='reglages':
        P=[]
        for k in range(8):
            a=k*45
            for r,u in((21,-14.5),(29,-9.5),(29,9.5),(21,14.5)): P.append((r*math.cos(G(a+u)),r*math.sin(G(a+u))))
        decoupe([rond(P,2.2),arc(0,0,10,0,360-9,39)],18,2.6,A);R=(0,G(12),G(-26))
    else:
        decoupe([rond([(-27,-10),(-14,-10),(4,-25),(4,25),(-14,10),(-27,10)],2.4)],18,2.6,A)
        if n=='son':
            for r in(17,29): tube([(4+x,0,z) for x,z in arc(0,0,r,-46,46)],3.1,A);[boule(3.1,(4+r*math.cos(G(q)),0,r*math.sin(G(q))),A) for q in(-46,46)]
        else:
            for s in(-1,1): tube([(13,0,-10*s),(33,0,10*s)],3.3,A);[boule(3.3,(x,0,z*s),A) for x,z in((13,-10),(33,10))]
        R=(0,0,G(-20))
    for o in set(bpy.data.objects)-avant: o.parent=e
    e.rotation_euler=R;bpy.context.view_layer.update();P=[]
    dg=bpy.context.evaluated_depsgraph_get()
    for o in e.children:
        q=o.evaluated_get(dg);me=q.to_mesh();P+=[o.matrix_world@v.co for v in me.vertices];q.to_mesh_clear()
    x=[p.x for p in P];z=[p.z+p.y*.16 for p in P];return (min(x)+max(x))/2,(min(z)+max(z))/2,max(max(x)-min(x),max(z)-min(z))
def nappe(f,NU,NV,ep,mats,damier=None):                               # une surface fine, éventuellement en damier
    V=[f(i/NU,j/NV) for j in range(NV+1) for i in range(NU+1)];F=[(j*(NU+1)+i,j*(NU+1)+i+1,(j+1)*(NU+1)+i+1,(j+1)*(NU+1)+i) for j in range(NV) for i in range(NU)]
    me=bpy.data.meshes.new('n');me.from_pydata(V,[],F);o=bpy.data.objects.new('n',me);bpy.context.collection.objects.link(o);bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.shade_smooth()
    for m in mats: o.data.materials.append(m)
    if damier:
        for p in me.polygons: k=p.index;p.material_index=(int((k%NU)/NU*damier[0])+int((k//NU)/NV*damier[1]))%2
    x=o.modifiers.new('s','SOLIDIFY');x.thickness=ep;x.offset=0;return o
PLATS=('fourchette','eclair','cadenas')
def satin():                                                          # les faces plates : un dégradé vertical, sinon elles ne renvoient que du noir
    A=mat('satin',.84,1,.22);nn=A.node_tree.nodes;ll=A.node_tree.links;ge=nn.new('ShaderNodeNewGeometry');dp=nn.new('ShaderNodeVectorMath');dp.operation='DOT_PRODUCT';dp.inputs[1].default_value=(-.34,0,.94)
    mr=nn.new('ShaderNodeMapRange');mr.inputs['From Min'].default_value=4;mr.inputs['From Max'].default_value=86;cr=nn.new('ShaderNodeValToRGB');k0,k1=cr.color_ramp.elements;k0.color=(.20,.21,.24,1);k1.color=(1,1,1,1);k=cr.color_ramp.elements.new(.5);k.color=(.58,.60,.65,1)
    ll.new(ge.outputs['Position'],dp.inputs[0]);ll.new(dp.outputs['Value'],mr.inputs[0]);ll.new(mr.outputs[0],cr.inputs[0]);ll.new(cr.outputs[0],nn['Principled BSDF'].inputs['Base Color']);return A
def motif(n):                                                         # les petits objets des panneaux ; renvoie leur parent, recentré à (0,0,45) et mis à l'échelle
    A=satin() if n in PLATS else chrome('A',.80,.17);N=mat('noir',.03,0,.16,1.);e=None;R=(0,0,G(-24))
    if n in('bouclier','couronne'): e,_=objet(n);R=dict(bouclier=(0,G(-3),G(24)),couronne=(G(-2),G(7),G(4)))[n]
    elif n=='roi': e=piece('roi',A);R=(0,G(50),G(-16))
    else:
        e=bpy.data.objects.new('m',None);bpy.context.collection.objects.link(e);avant=set(bpy.data.objects)
        if n=='fourchette':
            P=[(-5.4,-36),(5.4,-36),(4.0,22),(5.0,30),(15,40),(17,50),(17,86),(11.2,86),(11.2,56),(8.6,56),(8.6,86),(2.8,86),(2.8,56),(-2.8,56),(-2.8,86),(-8.6,86),(-8.6,56),(-11.2,56),(-11.2,86),(-17,86),(-17,50),(-15,40),(-5.0,30),(-4.0,22)]
            decoupe([rond(P,2.6)],6.4,2.1,A);R=(0,G(38),G(-30))
        elif n=='cible':
            for r,t in((31,4.6),(15,3.4)): tube([(r*math.cos(2*math.pi*i/120),0,r*math.sin(2*math.pi*i/120)) for i in range(120)],t,A,True)
            for k in range(4):
                a=k*math.pi/2;c,s_=math.cos(a),math.sin(a);tube([(22*c,0,22*s_),(44*c,0,44*s_)],3.0,A);boule(3.0,(22*c,0,22*s_),A);boule(3.0,(44*c,0,44*s_),A)
            boule(5.4,(0,0,0),A);R=(G(6),G(12),G(-34))
        elif n=='punaise':
            tourne([(0,0),(.4,.6),(2.0,14),(2.2,36),(2.2,36),(18,36.4),(20.6,37.6),(21,40),(20,42.4),(13,44.6),(9.4,49),(8.8,58),(10,64),(14.6,68.6),(17.6,70.4),(18.2,73.6),(17,76.6),(12,78.4),(0,79)],A,(0,0,0),N=180);R=(G(-10),G(34),0)
        elif n=='brochette':
            tourne([(0,-8),(.3,-7),(2.0,8),(2.0,128),(2.0,128),(0,128)],A,(0,0,0),N=48)
            tube([(8*math.cos(2*math.pi*i/60),0,136+8*math.sin(2*math.pi*i/60)) for i in range(60)],2.0,A,True)
            for z,r in((24,15),(57,16.5),(90,15)): boule(r,(0,0,z),A);tourne([(3.0,0),(3.0,0),(4.6,.4),(4.6,2.0),(3.0,2.4)],N,(0,0,z+r-1.6),N=48);tourne([(3.0,0),(3.0,0),(4.6,.4),(4.6,2.0),(3.0,2.4)],N,(0,0,z-r-.8),N=48)
            R=(0,G(44),G(-12))
        elif n=='eclair':
            decoupe([rond([(8,50),(-22,2),(-4,2),(-12,-46),(24,12),(5,12),(20,50)],2.2)],17,3.0,A);R=(0,G(6),G(-34))
        elif n=='cadenas':
            decoupe([rond([(-27,-24),(27,-24),(27,18),(-27,18)],7)],25,4.4,A);tube([(-16,0,10),(-16,0,30)]+[(16*math.cos(G(180-i*6)),0,30+16*math.sin(G(180-i*6))) for i in range(1,30)]+[(16,0,30),(16,0,10)],4.8,A)
            q=tourne([(0,0),(0,0),(5.4,0),(5.4,1),(0,1)],N,(0,-12.9,1),(G(90),0,0),64);q=decoupe([rond([(-2.2,0),(2.2,0),(3.6,-12),(-3.6,-12)],.8)],1.2,.3,N);q.location.y=-12.9;R=(0,G(4),G(-30))
        elif n=='drapeau':
            tourne([(0,-50),(0,-50),(2.6,-50),(2.6,52),(2.6,52),(0,52)],A,(0,0,0),N=64);boule(5,(0,0,54),A)
            nappe(lambda u,v:(2+u*70,-7.5*math.sin(u*6.6)*(u**.55),48-v*46-3.5*math.sin(u*5.2)*u),240,160,1.3,[A,N],(6,4));R=(0,G(9),G(-14))
        elif n=='de':
            q=cube(0,0,0,48,48,48,0,8);q.data.materials.append(A);bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=q;q.select_set(True);bpy.ops.object.shade_smooth()
            def pip(x,y,z): b=boule(5.2,(x,y,z),N);b.scale=tuple(.34 if abs(abs(k)-24)<.6 else 1 for k in(x,y,z))
            for a,b in((-12,-12),(12,12),(-12,12),(12,-12),(0,0)): pip(a,-24,b)
            for a,b in((-12,12),(0,0),(12,-12)): pip(24,a,b)
            for a,b in((0,0),): pip(a,b,24)
            R=(G(24),0,G(-34))
        elif n=='jetons':
            C=[(0,0),(0,0),(21,0),(22.6,.8),(23,2),(23,6),(22.6,7.2),(21,8),(18.6,8),(17.8,7.2),(17.4,6.8),(0,6.8)]
            for i,(dx,dy) in enumerate([(0,0),(1.4,-1),(-1.2,.6),(.8,1.2),(-.6,-1.2)]): tourne(C,A,(dx-12,dy,i*8.3),N=160)
            tourne(C,A,(24,-22,24),(G(78),0,G(24)),N=160);R=(G(16),0,G(-10))
        for o in set(bpy.data.objects)-avant: o.parent=e
    e.rotation_euler=R;bpy.context.view_layer.update()
    def boite():
        P=[];dg=bpy.context.evaluated_depsgraph_get()
        for o in e.children:
            q=o.evaluated_get(dg);me=q.to_mesh();P+=[o.matrix_world@v.co for v in me.vertices];q.to_mesh_clear()
        x=[p.x for p in P];z=[p.z+p.y*.2 for p in P];return (min(x)+max(x))/2,(min(z)+max(z))/2,max(max(x)-min(x),max(z)-min(z))
    k=86/boite()[2];e.scale=(k,k,k);bpy.context.view_layer.update();cx,cz,L=boite();e.location=(-cx,0,45-cz);return e
def tuile(n):
    A=mat('argent',.82,1,.2);N=mat('noir',.05,0,.2,1.);K=1.7
    def cam(z,vz,champ,dist=430,x=0,vx=0): c=camera((x,-dist,z),(vx,0,vz),85);c.data.sensor_width=85*champ/dist
    if n=='puzzles':
        for i,(a,b,dx) in enumerate([(-1,18,0),(19.5,38,-7),(39.5,56,6),(57.5,74,-5),(75.5,99,8)]):
            tranche(piece('cavalier',A,rz=G(-14)),a,b,dx)
        cam(40,47,140)
    elif n=='sansfaute':
        for i in range(6): piece('pion',A,(-62+i*31,i*58-60,0))
        cam(62,24,166,x=-60,vx=-4)
    elif n=='jours': piece('sablier',A,(0,0,0));cam(50,43,130)
    elif n=='niveau':
        for i,q in enumerate(['pion','cavalier','fou','tour','dame','roi']): piece(q,A,(-92+i*37,0,0),rz=G(-14 if q=='cavalier' else 20),s=.72+.06*i)
        cam(55,50,262)
    elif n=='mesure': piece('pion',A,(-22,-60,0));piece('dame',N,(20,30,0),s=1.0);cam(40,49,172)
    elif n=='rafale': pendule(A,N);cam(74,41,142,x=66,vx=0);lampe((-150,-230,190),(0,-16,36),90,60,520000);lampe((60,-300,20),(0,-16,30),16,120,150000);lampe((0,-60,210),(0,0,66),150,14,160000)
    elif n=='revanches': piece('cavalier',A,(-34,0,0),rz=G(-10));piece('cavalier',N,(34,0,0),rz=G(190));cam(40,47,160)
    elif n=='fourchettes': piece('cavalier',A,(0,-70,0),rz=G(-30));piece('roi',N,(-52,40,0),s=.9);piece('tour',N,(56,40,0));cam(44,48,176)
    elif n=='clouages': piece('fou',A,(-58,-60,0),rz=G(30));piece('cavalier',N,(0,10,0),rz=G(200));piece('roi',N,(58,90,0));cam(48,50,190)
    elif n=='finales': piece('roi',A,(-34,0,0));piece('pion',A,(6,-50,0));piece('roi',N,(48,50,0));cam(46,54,180)
    elif n=='mats': piece('roi',N,(-66,40,0),s=.95);piece('roi',A,(-46,-20,22.6),rx=0,ry=G(95.6),rz=G(-12));cam(52,42,196);lampe((-20,-180,150),(10,-20,20),130,30,620000);lampe((60,-40,190),(10,-20,20),150,24,420000)
    elif n=='analyses':
        e=piece('cavalier',A,rz=G(-14));F_=fil('cavalier',G(-14),.24)
        for o in F_:
            b=bmesh.new();b.from_mesh(o.data);bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(-1,0,0),plane_no=(-1,.25,0),clear_outer=True);b.to_mesh(o.data);b.free()
        for o in e.children:
            b=bmesh.new();b.from_mesh(o.data);bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(-1,0,0),plane_no=(1,-.25,0),clear_outer=True);b.to_mesh(o.data);b.free()
        cam(40,47,140)
    sol();eclairage(K,.004)
if __name__=='__main__':
    q=ARG[0];sp=int(os.environ.get('SP','72'))
    for n in ARG[1].split(','):
        propre()
        if q=='heros' and n=='pendule':
            pendule(mat('argent',.82,1,.2),mat('noir',.03,0,.16,1.));lampe((-150,-230,190),(0,-16,36),90,60,520000);lampe((60,-300,20),(0,-16,30),16,120,150000);lampe((0,-60,210),(0,0,66),150,14,160000);lampe((190,-40,120),(0,0,40),40,150,420000);lampe((-190,40,110),(0,0,40),30,150,420000)
            c=camera((74,-430,74),(0,0,41),85);c.data.sensor_width=85*144/430;eclairage(1.5,.004);rend('h-pendule',1350,1080,sp)
        elif q=='heros': piece(n,chrome(base=.72,rug=.15),rz=G(RZ[n]));eclairage(1.15*(HT[n]/94)**1.2);cadre(HT[n],1);rend('h-'+n,1080,1350,sp)
        elif q=='fil': fil(n,G(RZ[n]),.17);cadre(HT[n],1);rend('f-'+n,1080,1350,32)
        elif q=='tuile': tuile(n);rend('t-'+n,640,480,sp)
        elif q=='rang':
            H=rang(n);k=float(os.environ.get('TAILLE','1'));eclairage(dict(fer=1.5,platine=1.7,master=1.7,grandmaster=1.5).get(n,1.2)*(H/94)**1.2)
            if n=='diamant': ciel(5.5,3.2,.60)
            if n=='platine': ciel(2.2,.55,.35)
            if n in('master','grandmaster'): ciel(2.6,.42,.5)
            cadre(H,1);rend('r-'+n,int((1080 if n=='grandmaster' else 960 if n=='master' else 864)*k),int(1080*k),sp)
        elif q=='icone':
            cx,cz,L=icone(n);camera((cx,-430,cz+430*.16),(cx,0,cz),85,L*1.06);eclairage(.62,.03)
            lampe((cx-300,-330,cz+210),(cx,0,cz),260,260,6400000);lampe((cx+230,-300,cz+30),(cx,0,cz),60,260,700000);lampe((cx,-60,cz+330),(cx,0,cz),220,120,900000)
            rend('i-'+n,420,420,sp)
        elif q=='motif':
            motif(n);c=camera((0,-430,45+430*.2),(0,0,45),85);c.data.sensor_width=85*98/438
            eclairage(.7 if n in PLATS else 1.25,.03 if n in PLATS else .006)
            if n in PLATS: lampe((-300,-330,255),(0,0,45),260,260,5200000);lampe((230,-300,75),(0,0,45),60,260,700000)
            lampe((-120,-280,170),(0,0,45),80,90,260000);lampe((40,-300,-40),(0,0,40),140,24,60000);rend('o-'+n,560,560,sp)
        elif q=='joker':
            e,h=objet('torche');e.rotation_euler=(0,G(52),G(-14));bpy.context.view_layer.update();cible=(38,0,31)
            c=camera((cible[0],-430,cible[2]+64),cible,85);c.data.sensor_width=85*126/430
            eclairage(1.35,.004);lampe((cible[0]-120,-260,cible[2]+120),cible,70,90,240000);rend('h-j-torche',700,700,sp)
        print('FAIT',q,n,flush=True)
