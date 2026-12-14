# Tahminin karar değeri: geri testten kalibrasyon, 3 gün önceden uyarı ve göreli ekonomik değer (REV, maliyet-kayıp modeli).
# Kullanım: python -I scripts/karar_degeri.py web/data/geritest.json
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
E = 50.0
def secim(uf, rol='ana', pr='16:00_karar'):
    return [x for x in d['satirlar'] if x['protokol']==pr and x['rol']==rol and x['ufuk_gun']==uf and x['gercek_pm10'] is not None and x['asim_olasiligi'] is not None]
def tablo(R, uyar):
    H=F=M=Z=0
    for x,u in zip(R,uyar):
        o = x['gercek_pm10']>E
        if u and o: H+=1
        elif u: F+=1
        elif o: M+=1
        else: Z+=1
    return H,F,M,Z
def rev(H,F,M,Z,a):
    N=H+F+M+Z; s=(H+M)/N
    Ef=(H+F)/N*a + M/N; Ec=min(a,s); Ep=s*a
    return (Ec-Ef)/(Ec-Ep) if Ec>Ep else 0.0
print('ufuk | gun | asim gunu | taban oran')
for uf in (1,2,3):
    R=secim(uf); n=len(R); k=sum(x['gercek_pm10']>E for x in R)
    print(uf, n, k, round(k/n,3))
print('\nREV (model: esik = C/L) vs kalicilik (son 24s > 50)  [16:00, merkez]')
for uf in (1,2,3):
    R=secim(uf)
    per = tablo(R,[ (x['kiyas_son24s_1600'] or 0)>E for x in R])
    satir=[]
    for a in (0.1,0.2,0.3,0.4,0.5,0.6):
        m = tablo(R,[x['asim_olasiligi']>=a for x in R])
        satir.append(f"a={a}: model {rev(*m,a):.2f} / kalicilik {rev(*per,a):.2f} (H{m[0]} F{m[1]} M{m[2]})")
    print('ufuk',uf); print('  '+'\n  '.join(satir))
print('\nKalibrasyon (ufuk 1)')
for uf in (1,2,3):
    R=secim(uf); out=[]
    for lo,hi in ((0,.1),(.1,.3),(.3,.5),(.5,.7),(.7,.9),(.9,1.01)):
        B=[x for x in R if lo<=x['asim_olasiligi']<hi]
        if B: out.append(f"[{lo:.1f},{hi:.1f}) n={len(B)} gercek%={100*sum(x['gercek_pm10']>E for x in B)/len(B):.0f} ort.p%={100*sum(x['asim_olasiligi'] for x in B)/len(B):.0f}")
    print('ufuk',uf,' | '.join(out))
# ardisik kirli gun: 3 gun once uyarildi mi
print('\nKirli gunlerin kacinda 3/2/1 gun once p>=0.3 vardi')
by={uf:{x['hedef_tarihi']:x for x in secim(uf)} for uf in (1,2,3)}
kirli=[t for t,x in by[1].items() if x['gercek_pm10']>E]
for uf in (3,2,1):
    v=[t for t in kirli if t in by[uf] and by[uf][t]['asim_olasiligi']>=0.3]
    print(uf,'gun once:',len(v),'/',sum(t in by[uf] for t in kirli))
