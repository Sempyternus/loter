import pandas as pd, numpy as np
from scipy import stats
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.utils import get_column_letter as L
rows=[l.split('|') for l in open('tk_nums.txt').read().split('\n') if l]
df=pd.DataFrame(rows,columns=['n','fecha','tk','rk'])
w=pd.read_csv('tk_win.txt',header=None,names=['n','t15','tp','rw','rp'],dtype=str).fillna('')
df=df.merge(w,on='n').iloc[::-1].reset_index(drop=True)
df['tk_l']=df.tk.apply(lambda s:[int(x) for x in s.split()]); df['rk_l']=df.rk.apply(lambda s:[int(x) for x in s.split()])
df['date']=pd.to_datetime(df.fecha,format='%d/%m/%Y')
F='Arial'; hdr=Font(name=F,bold=True,color='FFFFFF'); hf=PatternFill('solid',fgColor='1F4E78')
base=Font(name=F,size=10); bold=Font(name=F,bold=True,size=10); note=Font(name=F,italic=True,size=9)
green=PatternFill('solid',fgColor='C6EFCE'); red=PatternFill('solid',fgColor='FFC7CE'); grey=PatternFill('solid',fgColor='EDEDED')
thin=Side(style='thin',color='BFBFBF'); bd=Border(top=thin,bottom=thin,left=thin,right=thin)
ctr=Alignment(horizontal='center',vertical='center',wrap_text=True)
def header(ws,row,vals,widths=None):
    for i,v in enumerate(vals,1):
        c=ws.cell(row,i,v); c.font=hdr; c.fill=hf; c.alignment=ctr; c.border=bd
    if widths:
        for i,x in enumerate(widths,1): ws.column_dimensions[L(i)].width=x
    ws.freeze_panes=ws.cell(row+1,1)
def fmt(ws,r1,r2,c2):
    for row in ws.iter_rows(min_row=r1,max_row=r2,max_col=c2):
        for c in row:
            if not c.font.bold: c.font=base
            c.border=bd
            if c.alignment.horizontal is None: c.alignment=Alignment(horizontal='center',vertical='center')
fn=lambda l:' - '.join(f'{x:02d}' for x in l)
wb=Workbook(); ws=wb.active; ws.title='Sorteos'
h=['Sorteo','Fecha']+[f'Telekino {i}' for i in range(1,16)]+[f'Rekino {i}' for i in range(1,16)]+['Telekino 15 aciertos','Rekino: ganadores','Rekino: premio c/u ($)']
header(ws,1,h,[8,11]+[4]*30+[16,12,14])
for c in range(3,18): ws.cell(1,c).fill=PatternFill('solid',fgColor='2F5597')
for c in range(18,33): ws.cell(1,c).fill=PatternFill('solid',fgColor='C55A11')
r=2
for _,d in df.iterrows():
    ws.cell(r,1,int(d.n)); ws.cell(r,2,d.date.to_pydatetime()).number_format='dd/mm/yyyy'
    for i,x in enumerate(d.tk_l): c=ws.cell(r,3+i,x); c.number_format='00'; c.fill=PatternFill('solid',fgColor='DDEBF7')
    for i,x in enumerate(d.rk_l): c=ws.cell(r,18+i,x); c.number_format='00'; c.fill=PatternFill('solid',fgColor='FCE4D6')
    t=d.t15; txt,f={'0':('VACANTE',red),'I':('VACANTE*',red),'?':('Sin dato',grey)}.get(t,('1 GANADOR',green))
    c=ws.cell(r,33,txt); c.fill=f
    if d.rw:
        ws.cell(r,34,int(d.rw)); c=ws.cell(r,35,int(d.rp)); c.number_format='$#,##0'
        if d.rw=='1':
            for cc in (34,35): ws.cell(r,cc).fill=green
    else: ws.cell(r,34,'Sin dato').fill=grey
    r+=1
NR=r-1; fmt(ws,2,NR,35)
ws.cell(r+1,1,'VACANTE* = la nota del sorteo 2456 informa que el pozo venía de 6 sorteos vacantes seguidos. Rekino nunca queda vacante: si 1 solo ganador, acertó los 15; si son varios, se reparte entre los de 14 aciertos (en verde, ganador único con 15).').font=note
ws.cell(r+2,1,'Fuentes: números de quini-6-resultados.com.ar/telekino; ganadores de las notas por sorteo de diariouno.com.ar y elonce.com (Lotería de la Provincia de Buenos Aires).').font=note
# Ganadores / Vacantes
g=wb.create_sheet('Ganadores'); v=wb.create_sheet('Vacantes')
header(g,1,['Sorteo','Fecha','Modalidad','Números sorteados','Ganadores 15 aciertos','Premio ($)'],[8,11,12,58,12,18])
header(v,1,['Sorteo','Fecha','Números sorteados (Telekino)','Observación'],[8,11,58,30])
gr=vr=2
for _,d in df.iterrows():
    if d.t15 not in ('0','I','?'):
        row=[int(d.n),d.date.to_pydatetime(),'Telekino',fn(d.tk_l),1,int(d.tp) if d.tp else None]
        for i,x in enumerate(row,1): g.cell(gr,i,x).fill=green
        g.cell(gr,2).number_format='dd/mm/yyyy'; g.cell(gr,6).number_format='$#,##0'; gr+=1
    if d.rw=='1':
        row=[int(d.n),d.date.to_pydatetime(),'Rekino',fn(d.rk_l),1,int(d.rp)]
        for i,x in enumerate(row,1): g.cell(gr,i,x)
        g.cell(gr,2).number_format='dd/mm/yyyy'; g.cell(gr,6).number_format='$#,##0'; gr+=1
    if d.t15 in ('0','I'):
        row=[int(d.n),d.date.to_pydatetime(),fn(d.tk_l),'Deducido (racha de 6 vacantes previa al 2456)' if d.t15=='I' else '']
        for i,x in enumerate(row,1): v.cell(vr,i,x)
        v.cell(vr,2).number_format='dd/mm/yyyy'; vr+=1
LG=gr-1; LV=vr-1; fmt(g,2,LG,6); fmt(v,2,LV,4)
g.cell(gr+1,1,'Premio del Telekino sólo cuando la fuente lo informa. Rekino: se listan las semanas con un único ganador de 15 aciertos.').font=note
v.cell(vr+1,1,'Total vacantes Telekino:').font=bold; v.cell(vr+1,3,f'=COUNTA(C2:C{LV})')
g.auto_filter.ref=f'A1:F{LG}'; v.auto_filter.ref=f'A1:D{LV}'
# Jugadas raras
jr=wb.create_sheet('Jugadas raras')
header(jr,1,['Sorteo','Fecha','Modalidad','Números','Suma','Pares','Motivo de rareza'],[8,11,12,58,7,7,55])
rr=[]; prev={}
for _,d in df.iterrows():
    for k,n in (('tk','Telekino'),('rk','Rekino')):
        l=d[k+'_l']; why=[]; run=best=1
        for a,b in zip(l,l[1:]):
            run=run+1 if b-a==1 else 1; best=max(best,run)
        if best>=8: why.append(f'{best} números consecutivos seguidos')
        s=sum(l)
        if s<164: why.append(f'suma muy baja ({s}; lo normal es 164-224)')
        if s>224: why.append(f'suma muy alta ({s}; lo normal es 164-224)')
        ev=sum(x%2==0 for x in l)
        if ev<=4: why.append(f'sólo {ev} pares (de 12 posibles)')
        if ev>=10: why.append(f'{ev} pares (de 12 posibles)')
        if k in prev:
            rep=len(set(l)&set(prev[k]))
            if rep>=11: why.append(f'repitió {rep} de 15 números del sorteo anterior')
            if rep<=7: why.append(f'sólo repitió {rep} números del sorteo anterior')
        prev[k]=l
        if why: rr.append([int(d.n),d.date.to_pydatetime(),n,fn(l),s,ev,'; '.join(why)])
    co=len(set(d.tk_l)&set(d.rk_l))
    if co>=12: rr.append([int(d.n),d.date.to_pydatetime(),'Ambos','—',None,None,f'Telekino y Rekino coincidieron en {co} de 15 números'])
for i,row in enumerate(rr,2):
    for j,x in enumerate(row,1): jr.cell(i,j,x)
    jr.cell(i,2).number_format='dd/mm/yyyy'; jr.cell(i,7).alignment=Alignment(horizontal='left',vertical='center',wrap_text=True)
NRARE=len(rr); fmt(jr,2,NRARE+1,7); jr.auto_filter.ref=f'A1:G{NRARE+1}'
jr.cell(NRARE+3,1,'Criterios (salen 15 de 25, así que lo normal es muy distinto al Quini): 8+ consecutivos; suma fuera de 164-224 (90% central); 4 o menos / 10 o más pares; 11+ o 7- repetidos del sorteo anterior; Telekino y Rekino con 12+ números iguales.').font=note
# Frecuencias
fr=wb.create_sheet('Frecuencias')
header(fr,1,['Número','Telekino','Rekino','Total','Esperado','Desvío','% de sorteos (Telekino)','Semanas sin salir (Telekino)','Ranking'],[9,10,10,9,10,9,14,14,9])
last={}
for idx,d in df.iterrows():
    for x in d.tk_l: last[x]=idx
for nn in range(1,26):
    r=nn+1; fr.cell(r,1,nn).number_format='00'
    fr.cell(r,2,f'=COUNTIF(Sorteos!$C$2:$Q${NR},A{r})'); fr.cell(r,3,f'=COUNTIF(Sorteos!$R$2:$AF${NR},A{r})')
    fr.cell(r,4,f'=B{r}+C{r}'); fr.cell(r,5,'=SUM($D$2:$D$26)/25').number_format='0.0'
    fr.cell(r,6,f'=D{r}-E{r}').number_format='+0.0;-0.0;0.0'
    fr.cell(r,7,f'=B{r}/COUNTA(Sorteos!$A$2:$A${NR})').number_format='0%'
    fr.cell(r,8,len(df)-1-last.get(nn,-1)); fr.cell(r,9,f'=RANK(D{r},$D$2:$D$26)')
fmt(fr,2,26,9)
fr.conditional_formatting.add('D2:D26',ColorScaleRule(start_type='min',start_color='5B9BD5',mid_type='percentile',mid_value=50,mid_color='FFFFFF',end_type='max',end_color='F8696B'))
fr.cell(28,1,'Cada número tiene 60% de chance de salir en cada sorteo (15 de 25). Esperado en el año: 52 sorteos × 2 modalidades × 0,6 ≈ 62,4 apariciones.').font=note
fr.auto_filter.ref='A1:I26'
# Resumen
rs=wb.create_sheet('Resumen y patrón',0)
rs.column_dimensions['A'].width=46; rs.column_dimensions['B'].width=22; rs.column_dimensions['C'].width=74
rs['A1']='Telekino y Rekino – Análisis del último año (21/12/2025 al 13/12/2026)'; rs['A1'].font=Font(name=F,bold=True,size=14,color='1F4E78')
allc=np.bincount([x for l in list(df.tk_l)+list(df.rk_l) for x in l],minlength=26)[1:]; chi=stats.chisquare(allc)
items=[
('Cómo se juega (importante)',None,None),
('¿Se eligen números?','NO','Cada cartón trae impresos 15 números al azar del 01 al 25 (los mismos para Telekino y Rekino). Se sortean 15 bolillas. No se eligen 3 números: lo único que podés elegir es qué cartón comprar.'),
('Probabilidad de acertar los 15','1 en 3.268.760','Es la cantidad de combinaciones posibles de 15 números entre 25. Igual para cualquier cartón.'),
(None,None,None),
('Cifras generales',None,None),
('Sorteos analizados',f'=COUNTA(Sorteos!A2:A{NR})','Domingos'),
('Telekino con ganador de 15 aciertos',f'=COUNTIF(Ganadores!C2:C{LG},"Telekino")','Ej.: 29/11/2026, $1.838 M (cortó una racha de 6 vacantes)'),
('Telekino vacante',f'=COUNTA(Vacantes!C2:C{LV})','2 sorteos sin dato (28/12/2025 y 04/01/2026)'),
('% vacante (con dato)','=B10/(B9+B10)','Mucho menos que Quini 6 (88%) y Loto Plus (98%): el Telekino es el más "ganable"'),
('Rekino con ganador único de 15 aciertos',f'=COUNTIF(Ganadores!C2:C{LG},"Rekino")','El resto de las semanas se reparte entre los de 14 aciertos'),
('Jugadas raras detectadas',f"=COUNTA('Jugadas raras'!A2:A{NRARE+1})",'Ver hoja Jugadas raras'),
(None,None,None),
('Números más y menos salidos (Telekino + Rekino)',None,None),
('Más salido',"=INDEX(Frecuencias!A2:A26,MATCH(MAX(Frecuencias!D2:D26),Frecuencias!D2:D26,0))",'Esperado ≈ 62,4 veces cada uno'),
('  Veces',"=MAX(Frecuencias!D2:D26)",''),
('Menos salido',"=INDEX(Frecuencias!A2:A26,MATCH(MIN(Frecuencias!D2:D26),Frecuencias!D2:D26,0))",''),
('  Veces',"=MIN(Frecuencias!D2:D26)",''),
(None,None,None),
('Patrón lógico encontrado',None,None),
('Prueba de azar (chi-cuadrado, 24 g.l.)',round(chi.statistic,1),f'p = {chi.pvalue:.2f}: frecuencias normales para el azar, sin sesgo.'),
('Pares por sorteo (de 12 posibles)','7 u 8','El 77% de los sorteos tiene entre 6 y 8 pares.'),
('Suma de los 15 números','≈ 195','El 90% suma entre 164 y 224.'),
('Repetidos del sorteo anterior','8 a 10 de 15','Lo esperable: como salen 15 de 25, siempre se repite más de la mitad.'),
(None,None,None),
('Suposición',None,None),
('Conclusión','Azar puro','No hay forma de predecir. Como el cartón viene impreso al azar, todos los cartones tienen exactamente la misma chance.'),
('Si podés elegir entre varios cartones','Ver hoja "Cartones sugeridos"','Elegí uno con perfil "típico": 7-8 pares, suma 185-205 y números repartidos (no 10 seguidos). No aumenta la probabilidad, pero evita cartones de perfil muy raro.'),
(None,None,None),
('Aviso','','Jugar compulsivamente es perjudicial para la salud. Datos informativos; vale el extracto oficial de la Lotería de la Provincia de Buenos Aires.'),
]
r=3
for a,b,c in items:
    if a is None: r+=1; continue
    ca=rs.cell(r,1,a)
    if b is None and c is None:
        ca.font=hdr; ca.fill=hf
        for cc in (2,3): rs.cell(r,cc).fill=hf
    else:
        ca.font=base; cb=rs.cell(r,2,b); cb.font=bold; cb.alignment=ctr
        cc=rs.cell(r,3,c); cc.font=base; cc.alignment=Alignment(wrap_text=True,vertical='center')
        for x in (ca,cb,cc): x.border=bd
    r+=1
# Cartones sugeridos
cs=wb.create_sheet('Cartones sugeridos')
header(cs,1,['Cartón']+[str(i) for i in range(1,16)]+['Pares','Suma','Perfil'],[10]+[4.5]*15+[7,7,46])
C=[('A',[1,2,4,7,9,12,13,15,16,17,19,20,22,24,25],'Los 10 más salidos del año + relleno parejo'),
   ('B',[1,3,4,6,7,9,12,14,16,17,18,20,21,24,25],'Perfil típico: 8 pares, bien repartido'),
   ('C',[2,4,5,7,8,9,11,12,13,16,18,19,21,23,24],'Incluye algunos de los menos salidos (11, 21, 23) + perfil típico')]
for i,(nm,l,p) in enumerate(C,2):
    cs.cell(i,1,nm)
    for j,x in enumerate(l): cs.cell(i,2+j,x).number_format='00'
    cs.cell(i,17,f'=SUMPRODUCT(--(MOD(B{i}:P{i},2)=0))'); cs.cell(i,18,f'=SUM(B{i}:P{i})'); cs.cell(i,19,p)
fmt(cs,2,4,19)
cs.cell(6,1,'Sirven como guía si en la agencia o en la web te dejan elegir entre cartones: buscá uno parecido. Todos tienen la misma probabilidad (1 en 3.268.760).').font=note
rs['B11'].number_format='0%'
wb.save('Telekino_ultimo_anio.xlsx'); print(NR,LG,LV,NRARE)
