import pandas as pd, numpy as np, math, datetime as dt
from scipy import stats
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.utils import get_column_letter as L
df=pd.read_csv('q6.csv',dtype=str).iloc[::-1].reset_index(drop=True)
M=[('trad','Tradicional'),('seg','La Segunda'),('rev','Revancha'),('ss','Siempre Sale')]
W={'trad':('t6w','t6p'),'seg':('s6w','s6p'),'rev':('r6w','r6p')}
for k,_ in M: df[k+'_l']=df[k].apply(lambda s:[int(x) for x in s.split()])
df['date']=pd.to_datetime(df.fecha,format='%d-%m-%Y')
DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']
F='Arial'; hdr=Font(name=F,bold=True,color='FFFFFF'); hf=PatternFill('solid',fgColor='1F4E78')
base=Font(name=F,size=10); bold=Font(name=F,bold=True,size=10)
green=PatternFill('solid',fgColor='C6EFCE'); red=PatternFill('solid',fgColor='FFC7CE'); yel=PatternFill('solid',fgColor='FFEB9C')
thin=Side(style='thin',color='BFBFBF'); bd=Border(top=thin,bottom=thin,left=thin,right=thin)
ctr=Alignment(horizontal='center',vertical='center',wrap_text=True)
def header(ws,row,vals,widths=None):
    for i,v in enumerate(vals,1):
        c=ws.cell(row,i,v); c.font=hdr; c.fill=hf; c.alignment=ctr; c.border=bd
    if widths:
        for i,w in enumerate(widths,1): ws.column_dimensions[L(i)].width=w
    ws.freeze_panes=ws.cell(row+1,1)
def fmt(ws,r1,r2,c2):
    for row in ws.iter_rows(min_row=r1,max_row=r2,max_col=c2):
        for c in row:
            c.font=c.font if c.font.bold else base; c.border=bd
            if c.alignment.horizontal is None: c.alignment=Alignment(horizontal='center',vertical='center')
fn=lambda l:' - '.join(f'{x:02d}' for x in l)
wb=Workbook()
# ---------- Sorteos
ws=wb.active; ws.title='Sorteos'
h=['Sorteo','Fecha','Día']
for _,n in M: h+= [f'{n} {i}' for i in range(1,7)]
h+=['Tradicional 6 aciertos','La Segunda 6 aciertos','Revancha 6 aciertos','Siempre Sale (aciertos / ganadores)']
header(ws,1,h,[8,11,10]+[4.5]*24+[14,14,14,16])
for c in range(4,28): ws.cell(1,c).value=ws.cell(1,c).value.split()[-1] if False else ws.cell(1,c).value
r=2
for _,d in df.iterrows():
    ws.cell(r,1,int(d.n)); c=ws.cell(r,2,d.date.to_pydatetime()); c.number_format='dd/mm/yyyy'
    ws.cell(r,3,DIAS[d.date.weekday()])
    col=4
    for k,_ in M:
        for x in d[k+'_l']: ws.cell(r,col,x).number_format='00'; col+=1
    for k in ['trad','seg','rev']:
        w=int(d[W[k][0]]); c=ws.cell(r,col,'VACANTE' if w==0 else f'{w} ganador'+('es' if w>1 else ''))
        c.fill=red if w==0 else green; col+=1
    ws.cell(r,col,f'{d.ssA} aciertos / {d.ssW}'); r+=1
fmt(ws,2,r-1,len(h))
# shade modality groups
cols=['DDEBF7','FCE4D6','E2EFDA','FFF2CC']
for gi in range(4):
    for c in range(4+gi*6,10+gi*6):
        ws.cell(1,c).fill=PatternFill('solid',fgColor=['2F5597','C55A11','548235','BF8F00'][gi])
        for rr in range(2,r): ws.cell(rr,c).fill=PatternFill('solid',fgColor=cols[gi])
NR=r-1
ws.cell(r+1,1,'Fuente: quini-6-resultados.com.ar (detalle por sorteo), cotejado con lotteryguru.com. El sorteo del miércoles 15/07/2026 se realizó el jueves 16/07/2026.').font=Font(name=F,italic=True,size=9)
# ---------- Ganadores / Vacantes
g=wb.create_sheet('Ganadores'); v=wb.create_sheet('Vacantes')
header(g,1,['Sorteo','Fecha','Modalidad','Números sorteados','Ganadores (6 aciertos)','Premio total 6 aciertos ($)'],[8,11,14,24,12,20])
header(v,1,['Sorteo','Fecha','Modalidad','Números sorteados','Pozo vacante 6 aciertos ($)'],[8,11,14,24,20])
gr=vr=2
for _,d in df.iterrows():
    for k,n in M[:3]:
        w=int(d[W[k][0]]); p=int(d[W[k][1]])
        if w>0:
            row=[int(d.n),d.date.to_pydatetime(),n,fn(d[k+'_l']),w,p]; t=g; rr=gr; gr+=1
        else:
            row=[int(d.n),d.date.to_pydatetime(),n,fn(d[k+'_l']),p]; t=v; rr=vr; vr+=1
        for i,x in enumerate(row,1): t.cell(rr,i,x)
        t.cell(rr,2).number_format='dd/mm/yyyy'; t.cell(rr,len(row)).number_format='$#,##0'
    if d.ssA=='6':
        row=[int(d.n),d.date.to_pydatetime(),'Siempre Sale',fn(d.ss_l),int(d.ssW),None]
        for i,x in enumerate(row,1): g.cell(gr,i,x)
        g.cell(gr,2).number_format='dd/mm/yyyy'; g.cell(gr,6,'(6 aciertos, hecho poco habitual)'); gr+=1
fmt(g,2,gr-1,6); fmt(v,2,vr-1,5)
g.cell(gr+1,1,'Total filas con ganador de 6 aciertos:').font=bold; g.cell(gr+1,5,f'=COUNTA(C2:C{gr-1})')
g.cell(gr+2,1,'Siempre Sale siempre paga; aquí se listan sólo las noches en que lo ganó alguien con 6 aciertos.').font=Font(name=F,italic=True,size=9)
v.cell(vr+1,1,'Total de pozos vacantes:').font=bold; v.cell(vr+1,5,f'=COUNTA(C2:C{vr-1})')
for t,last in ((g,gr-1),(v,vr-1)): t.auto_filter.ref=f'A1:{L(t.max_column)}{last}'
# ---------- Jugadas raras
jr=wb.create_sheet('Jugadas raras')
header(jr,1,['Sorteo','Fecha','Modalidad','Números','Suma','Pares','Motivo de rareza'],[8,11,14,24,7,7,60])
rows=[]; prev={}
for _,d in df.iterrows():
    for k,n in M:
        l=d[k+'_l']; why=[]
        run=1;best=1
        for a,b in zip(l,l[1:]):
            run=run+1 if b-a==1 else 1; best=max(best,run)
        if best>=3: why.append(f'{best} números consecutivos')
        s=sum(l)
        if s<83: why.append(f'suma muy baja ({s})')
        if s>182: why.append(f'suma muy alta ({s})')
        ev=sum(x%2==0 for x in l)
        if ev==6: why.append('todos pares')
        if ev==0: why.append('todos impares')
        if max(l)<=22: why.append('todos en la mitad baja (00-22)')
        if min(l)>=23: why.append('todos en la mitad alta (23-45)')
        dec=np.bincount([x//10 for x in l],minlength=5)
        if dec.max()>=4: why.append(f'{dec.max()} números en la misma decena ({dec.argmax()*10:02d}-{min(dec.argmax()*10+9,45)})')
        if k in prev:
            rep=sorted(set(l)&set(prev[k]))
            if len(rep)>=3: why.append(f'repite {len(rep)} números del sorteo anterior ({fn(rep)})')
        prev[k]=l
        if why: rows.append([int(d.n),d.date.to_pydatetime(),n,fn(l),s,ev,'; '.join(why)])
    common=set(d.trad_l)&set(d.seg_l)&set(d.rev_l)&set(d.ss_l)
    if common: rows.append([int(d.n),d.date.to_pydatetime(),'Las 4 modalidades','—',None,None,f'El {fn(sorted(common))} salió en las 4 modalidades la misma noche'])
for i,row in enumerate(rows,2):
    for j,x in enumerate(row,1): jr.cell(i,j,x)
    jr.cell(i,2).number_format='dd/mm/yyyy'; jr.cell(i,7).alignment=Alignment(horizontal='left',vertical='center',wrap_text=True)
fmt(jr,2,len(rows)+1,7); jr.auto_filter.ref=f'A1:G{len(rows)+1}'
jr.cell(len(rows)+3,1,'Criterios: 3+ consecutivos; suma fuera del rango 83-182 (90% central); todos pares o impares; los 6 en una misma mitad; 4+ en la misma decena; 3+ repetidos del sorteo anterior de la misma modalidad; número presente en las 4 modalidades.').font=Font(name=F,italic=True,size=9)
NRARE=len(rows)
# ---------- Frecuencias (formulas)
fr=wb.create_sheet('Frecuencias')
header(fr,1,['Número','Tradicional','La Segunda','Revancha','Siempre Sale','Total','Esperado (promedio)','Desvío vs esperado','Sorteos sin salir (atraso, Trad.)','Ranking'],[9,12,12,12,12,9,12,12,14,9])
rng={k:f"Sorteos!${L(4+i*6)}$2:${L(9+i*6)}${NR}" for i,(k,_) in enumerate(M)}
last_trad={}
for idx,d in df.iterrows():
    for x in d.trad_l: last_trad[x]=idx
for nnum in range(46):
    r=nnum+2; fr.cell(r,1,nnum).number_format='00'
    for i,(k,_) in enumerate(M): fr.cell(r,2+i,f'=COUNTIF({rng[k]},A{r})')
    fr.cell(r,6,f'=SUM(B{r}:E{r})'); fr.cell(r,7,f'=SUM($F$2:$F$47)/46').number_format='0.0'
    fr.cell(r,8,f'=F{r}-G{r}').number_format='+0.0;-0.0;0.0'
    fr.cell(r,9,len(df)-1-last_trad.get(nnum,-1))
    fr.cell(r,10,f'=RANK(F{r},$F$2:$F$47)')
fmt(fr,2,47,10)
fr.conditional_formatting.add('F2:F47',ColorScaleRule(start_type='min',start_color='5B9BD5',mid_type='percentile',mid_value=50,mid_color='FFFFFF',end_type='max',end_color='F8696B'))
fr.conditional_formatting.add('I2:I47',ColorScaleRule(start_type='min',start_color='FFFFFF',end_type='max',end_color='F4B183'))
fr.cell(49,1,'Total de bolillas analizadas:').font=bold; fr.cell(49,6,'=SUM(F2:F47)')
fr.cell(50,1,'Atraso: cuántos sorteos tradicionales pasaron desde la última vez que salió el número (dato calculado al 16/12/2026).').font=Font(name=F,italic=True,size=9)
fr.auto_filter.ref='A1:J47'
# ---------- Resumen
rs=wb.create_sheet('Resumen y patrón',0)
rs.column_dimensions['A'].width=46; rs.column_dimensions['B'].width=22; rs.column_dimensions['C'].width=70
rs['A1']='Quini 6 – Análisis del último año (17/12/2025 al 16/12/2026)'; rs['A1'].font=Font(name=F,bold=True,size=14,color='1F4E78')
allc=np.bincount([x for k,_ in M for l in df[k+'_l'] for x in l],minlength=46)
chi=stats.chisquare(allc)
draws=[l for k,_ in M for l in df[k+'_l']]
pc=1-math.comb(41,6)/math.comb(46,6); oc=np.mean([any(b-a==1 for a,b in zip(l,l[1:])) for l in draws])
items=[
('Cifras generales',None,None),
('Sorteos analizados',f'=COUNTA(Sorteos!A2:A{NR})','Miércoles y domingos; 4 modalidades por sorteo'),
('Combinaciones sorteadas (sorteos × 4)',f'=B4*4',''),
('Pozos de 6 aciertos con ganador (Trad/Seg/Rev)',f"=COUNTIF(Ganadores!C2:C{gr-1},\"<>Siempre Sale\")",'Ver hoja Ganadores'),
('Pozos vacantes (Trad/Seg/Rev)',f'=COUNTA(Vacantes!C2:C{vr-1})','Ver hoja Vacantes'),
('% de pozos vacantes','=B7/(B4*3)','Lo normal: casi 9 de cada 10 pozos quedan vacantes'),
('  Tradicional con ganador',f'=COUNTIF(Ganadores!C2:C{gr-1},"Tradicional")',''),
('  La Segunda con ganador',f'=COUNTIF(Ganadores!C2:C{gr-1},"La Segunda")',''),
('  Revancha con ganador',f'=COUNTIF(Ganadores!C2:C{gr-1},"Revancha")',''),
('Jugadas raras detectadas',f"=COUNTA('Jugadas raras'!A2:A{NRARE+1})",'Ver hoja Jugadas raras (criterios al pie)'),
(None,None,None),
('Números más y menos salidos (todas las modalidades)',None,None),
('Más salido',"=INDEX(Frecuencias!A2:A47,MATCH(MAX(Frecuencias!F2:F47),Frecuencias!F2:F47,0))",'Empatan 08 y 14 con 67 apariciones. Total: 2.520 bolillas, promedio ≈ 54,8 por número'),
('  Veces',"=MAX(Frecuencias!F2:F47)",''),
('Menos salido',"=INDEX(Frecuencias!A2:A47,MATCH(MIN(Frecuencias!F2:F47),Frecuencias!F2:F47,0))",''),
('  Veces',"=MIN(Frecuencias!F2:F47)",''),
(None,None,None),
('Patrón lógico encontrado',None,None),
('Prueba de azar (chi-cuadrado, 45 g.l.)',round(chi.statistic,1),f'p = {chi.pvalue:.2f}. Un p tan alto indica que las diferencias entre números "calientes" y "fríos" son las esperables por puro azar. No hay sesgo detectable.'),
('% de combinaciones con al menos 2 consecutivos',round(oc,3),f'Teórico por azar: {pc:.1%}. Coincide casi exacto: los consecutivos no son "raros", salen en la mitad de los sorteos.'),
('Suma promedio de los 6 números',round(float(np.mean([sum(l) for l in draws])),1),'Teórico: 135. El 90% de las jugadas suma entre 83 y 182.'),
('Pares/impares más frecuente','3 pares + 3 impares','Y luego 2/4 y 4/2: juntos cubren el 78% de las jugadas, igual que lo que predice la probabilidad.'),
('Pozos vacantes','≈ 88%','El patrón más claro es económico, no numérico: el pozo se acumula muchas semanas y luego cae con premios récord (ej.: 16/08 Tradicional $7.651 M; 20/09 Revancha $9.179 M).'),
(None,None,None),
('Suposición',None,None),
('Conclusión','Azar puro','Con 105 sorteos no aparece ningún patrón que permita predecir números. Los calientes (08, 14, 07, 25) y los fríos (11, 39, 18) cambian de un año a otro.'),
('Si igual querés elegir con criterio','Sugerencia práctica','No sube la probabilidad de ganar (1 en 9.366.819 por modalidad), pero sí el premio esperado: evitá combinaciones muy jugadas (sólo fechas 1-31, secuencias, múltiplos), mezclá 3 pares/3 impares, ambas mitades y una suma entre 110 y 160, para no tener que compartir el pozo.'),
('Combinación de ejemplo con ese criterio','04 - 13 - 22 - 33 - 38 - 41','Es sólo ilustrativa: tiene exactamente la misma probabilidad que cualquier otra.'),
(None,None,None),
('Aviso','','Jugar compulsivamente es perjudicial para la salud. Estos datos son informativos; ante discrepancias vale el extracto oficial de la Lotería de Santa Fe.'),
]
r=3
for a,b,c in items:
    if a is None: r+=1; continue
    ca=rs.cell(r,1,a)
    if b is None and c is None:
        ca.font=hdr; ca.fill=hf
        for cc in (2,3): rs.cell(r,cc).fill=hf
    else:
        ca.font=base; cb=rs.cell(r,2,b); cb.font=bold; cb.alignment=Alignment(horizontal='center',vertical='center',wrap_text=True)
        cc=rs.cell(r,3,c); cc.font=base; cc.alignment=Alignment(wrap_text=True,vertical='center')
        for x in (ca,cb,cc): x.border=bd
    r+=1
rs['B8'].number_format='0.0%'; rs['B22'].number_format='0.0%'
for rr in (15,17): rs.cell(rr,2).number_format='00'
wb.save('Quini6_ultimo_anio.xlsx'); print(NR,gr,vr,NRARE)
