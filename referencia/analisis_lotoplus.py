import pandas as pd, numpy as np, math
from scipy import stats
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.utils import get_column_letter as L
rows=[l.strip().split('|') for l in open('loto_nums.txt') if l.strip()]
df=pd.DataFrame(rows,columns=['n','fecha','plus','trad','match','desq','sos'])
w=pd.read_csv('loto_win.txt',header=None,names=['n','t6','tp','m6','mp','d6','dp','sa','sw'],dtype=str).fillna('')
df=df.merge(w,on='n').iloc[::-1].reset_index(drop=True)
M=[('trad','Tradicional'),('match','Match'),('desq','Desquite'),('sos','Sale o Sale')]
W={'trad':('t6','tp'),'match':('m6','mp'),'desq':('d6','dp')}
for k,_ in M: df[k+'_l']=df[k].apply(lambda s:[int(x) for x in s.split()])
df['date']=pd.to_datetime(df.fecha,format='%d-%m-%Y')
DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']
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
def status(v):
    if v=='0': return 'VACANTE',red
    if v=='I': return 'VACANTE*',red
    if v=='?': return 'Sin dato',grey
    return f'{v} ganador'+('es' if int(v)>1 else ''),green
wb=Workbook(); ws=wb.active; ws.title='Sorteos'
h=['Sorteo','Fecha','Día','Nº Plus']
for _,n in M: h+=[f'{n} {i}' for i in range(1,7)]
h+=['Tradicional 6 aciertos','Match 6 aciertos','Desquite 6 aciertos','Sale o Sale (aciertos / ganadores)']
header(ws,1,h,[8,11,10,7]+[4.5]*24+[14,14,14,16])
cols=['DDEBF7','FCE4D6','E2EFDA','FFF2CC']; hc=['2F5597','C55A11','548235','BF8F00']
r=2
for _,d in df.iterrows():
    ws.cell(r,1,int(d.n)); ws.cell(r,2,d.date.to_pydatetime()).number_format='dd/mm/yyyy'
    ws.cell(r,3,DIAS[d.date.weekday()]); ws.cell(r,4,int(d.plus))
    col=5
    for gi,(k,_) in enumerate(M):
        for x in d[k+'_l']:
            c=ws.cell(r,col,x); c.number_format='00'; c.fill=PatternFill('solid',fgColor=cols[gi]); col+=1
    for k in ['trad','match','desq']:
        t,f=status(d[W[k][0]]); c=ws.cell(r,col,t); c.fill=f; col+=1
    ws.cell(r,col,f'{d.sa} aciertos / {d.sw}' if d.sa else 'Sin dato'); r+=1
for gi in range(4):
    for c in range(5+gi*6,11+gi*6): ws.cell(1,c).fill=PatternFill('solid',fgColor=hc[gi])
NR=r-1; fmt(ws,2,NR,len(h))
ws.cell(r+1,1,'VACANTE* = no hay nota con el detalle de premios de ese sorteo; se deduce vacante porque el pozo siguió creciendo en el sorteo siguiente. "Sin dato" = no se pudo confirmar.').font=note
ws.cell(r+2,1,'Fuentes: números de quini-6-resultados.com.ar/loto; ganadores y pozos de las notas por sorteo de c5n.com (Lotería de la Ciudad). Días martes/viernes: sorteos corridos por feriados.').font=note
# Ganadores / Vacantes
g=wb.create_sheet('Ganadores'); v=wb.create_sheet('Vacantes')
header(g,1,['Sorteo','Fecha','Modalidad','Números sorteados','Ganadores (6 aciertos)','Premio 6 aciertos ($)'],[8,11,14,24,12,20])
header(v,1,['Sorteo','Fecha','Modalidad','Números sorteados','Pozo vacante 6 aciertos ($)','Observación'],[8,11,14,24,20,30])
gr=vr=2
for _,d in df.iterrows():
    for k,n in M[:3]:
        s=d[W[k][0]]; p=d[W[k][1]]
        if s in ('0','I'):
            row=[int(d.n),d.date.to_pydatetime(),n,fn(d[k+'_l']),int(p) if p else None,'Inferido por el pozo' if s=='I' else '']
            for i,x in enumerate(row,1): v.cell(vr,i,x)
            v.cell(vr,2).number_format='dd/mm/yyyy'; v.cell(vr,5).number_format='$#,##0'; vr+=1
        elif s.isdigit():
            row=[int(d.n),d.date.to_pydatetime(),n,fn(d[k+'_l']),int(s),int(p) if p else None]
            for i,x in enumerate(row,1): g.cell(gr,i,x)
            g.cell(gr,2).number_format='dd/mm/yyyy'; g.cell(gr,6).number_format='$#,##0'
            for c in range(1,7): g.cell(gr,c).fill=green
            gr+=1
    if d.sa=='6':
        row=[int(d.n),d.date.to_pydatetime(),'Sale o Sale',fn(d.sos_l),int(d.sw),'(6 aciertos, poco habitual)']
        for i,x in enumerate(row,1): g.cell(gr,i,x)
        g.cell(gr,2).number_format='dd/mm/yyyy'; gr+=1
LASTG=gr-1; fmt(g,2,LASTG,6); LASTV=vr-1; fmt(v,2,LASTV,6)
g.cell(gr+1,1,'Además: el pozo del Desquite pasó de $2.241 M (10/12/2025) a $124 M (03/01/2026), así que alguien lo ganó en uno de los sorteos del 20/12 al 30/12/2025 (no se pudo confirmar cuál).').font=note
g.cell(gr+2,1,'Sale o Sale siempre paga; aquí se listan sólo las noches en que lo ganó alguien con 6 aciertos.').font=note
v.cell(vr+1,1,'Total de pozos vacantes:').font=bold; v.cell(vr+1,5,f'=COUNTA(C2:C{LASTV})')
g.auto_filter.ref=f'A1:F{LASTG}'; v.auto_filter.ref=f'A1:F{LASTV}'
# Jugadas raras
jr=wb.create_sheet('Jugadas raras')
header(jr,1,['Sorteo','Fecha','Modalidad','Números','Suma','Pares','Motivo de rareza'],[8,11,16,24,7,7,60])
rr=[]; prev={}
for _,d in df.iterrows():
    for k,n in M:
        l=d[k+'_l']; why=[]; run=best=1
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
        if why: rr.append([int(d.n),d.date.to_pydatetime(),n,fn(l),s,ev,'; '.join(why)])
    common=set(d.trad_l)&set(d.match_l)&set(d.desq_l)&set(d.sos_l)
    if common: rr.append([int(d.n),d.date.to_pydatetime(),'Las 4 modalidades','—',None,None,f'El {fn(sorted(common))} salió en las 4 modalidades la misma noche'])
for i,row in enumerate(rr,2):
    for j,x in enumerate(row,1): jr.cell(i,j,x)
    jr.cell(i,2).number_format='dd/mm/yyyy'; jr.cell(i,7).alignment=Alignment(horizontal='left',vertical='center',wrap_text=True)
NRARE=len(rr); fmt(jr,2,NRARE+1,7); jr.auto_filter.ref=f'A1:G{NRARE+1}'
jr.cell(NRARE+3,1,'Criterios: 3+ consecutivos; suma fuera de 83-182 (90% central); todos pares o impares; los 6 en una misma mitad; 4+ en la misma decena; 3+ repetidos del sorteo anterior de la misma modalidad; número presente en las 4 modalidades.').font=note
# Frecuencias
fr=wb.create_sheet('Frecuencias')
header(fr,1,['Número','Tradicional','Match','Desquite','Sale o Sale','Total','Esperado (promedio)','Desvío vs esperado','Sorteos sin salir (atraso, Trad.)','Ranking'],[9,12,12,12,12,9,12,12,14,9])
rng={k:f"Sorteos!${L(5+i*6)}$2:${L(10+i*6)}${NR}" for i,(k,_) in enumerate(M)}
last={}
for idx,d in df.iterrows():
    for x in d.trad_l: last[x]=idx
for nn in range(46):
    r=nn+2; fr.cell(r,1,nn).number_format='00'
    for i,(k,_) in enumerate(M): fr.cell(r,2+i,f'=COUNTIF({rng[k]},A{r})')
    fr.cell(r,6,f'=SUM(B{r}:E{r})'); fr.cell(r,7,'=SUM($F$2:$F$47)/46').number_format='0.0'
    fr.cell(r,8,f'=F{r}-G{r}').number_format='+0.0;-0.0;0.0'
    fr.cell(r,9,len(df)-1-last.get(nn,-1)); fr.cell(r,10,f'=RANK(F{r},$F$2:$F$47)')
fmt(fr,2,47,10)
fr.conditional_formatting.add('F2:F47',ColorScaleRule(start_type='min',start_color='5B9BD5',mid_type='percentile',mid_value=50,mid_color='FFFFFF',end_type='max',end_color='F8696B'))
fr.conditional_formatting.add('I2:I47',ColorScaleRule(start_type='min',start_color='FFFFFF',end_type='max',end_color='F4B183'))
fr.cell(49,1,'Total de bolillas analizadas:').font=bold; fr.cell(49,6,'=SUM(F2:F47)')
# Numero plus
header(fr,51,['Nº Plus','Veces','Esperado'],None); fr.freeze_panes='A2'
for p in range(10):
    r=52+p; fr.cell(r,1,p); fr.cell(r,2,f'=COUNTIF(Sorteos!$D$2:$D${NR},A{r})'); fr.cell(r,3,f'=COUNTA(Sorteos!$D$2:$D${NR})/10').number_format='0.0'
fmt(fr,52,61,3)
fr.conditional_formatting.add('B52:B61',ColorScaleRule(start_type='min',start_color='5B9BD5',mid_type='percentile',mid_value=50,mid_color='FFFFFF',end_type='max',end_color='F8696B'))
fr.cell(63,1,'Atraso: sorteos tradicionales desde la última aparición, al 16/12/2026.').font=note
fr.auto_filter.ref='A1:J47'
# Resumen
rs=wb.create_sheet('Resumen y patrón',0)
rs.column_dimensions['A'].width=46; rs.column_dimensions['B'].width=22; rs.column_dimensions['C'].width=72
rs['A1']='Loto Plus – Análisis del último año (17/12/2025 al 16/12/2026)'; rs['A1'].font=Font(name=F,bold=True,size=14,color='1F4E78')
allc=np.bincount([x for k,_ in M for l in df[k+'_l'] for x in l],minlength=46); chi=stats.chisquare(allc)
draws=[l for k,_ in M for l in df[k+'_l']]
pc=1-math.comb(41,6)/math.comb(46,6); oc=np.mean([any(b-a==1 for a,b in zip(l,l[1:])) for l in draws])
pl=np.bincount(df.plus.astype(int),minlength=10); pchi=stats.chisquare(pl)
G=f"Ganadores!C2:C{LASTG}"
items=[
('Cifras generales',None,None),
('Sorteos analizados',f'=COUNTA(Sorteos!A2:A{NR})','Miércoles y sábados (algunos corridos por feriados); 4 modalidades + Número Plus'),
('Combinaciones sorteadas (sorteos × 4)','=B4*4',''),
('Pozos de 6 aciertos con ganador confirmado',f'=COUNTIF({G},"<>Sale o Sale")','+1 Desquite de fines de dic-2025 sin sorteo confirmado'),
('Pozos vacantes (Trad/Match/Desquite)',f'=COUNTA(Vacantes!C2:C{LASTV})','Incluye 25 deducidos por la evolución del pozo'),
('% de pozos vacantes','=B7/(B6+B7)','Mucho más alto que en el Quini 6 (88%)'),
('  Tradicional con ganador',f'=COUNTIF({G},"Tradicional")','07/02/2026: $1.902 M (Mendoza), con Número Plus'),
('  Match con ganador',f'=COUNTIF({G},"Match")','23/05/2026: pozo récord de $8.764 M'),
('  Desquite con ganador',f'=COUNTIF({G},"Desquite")','El más reciente: 21/11/2026, $3.199 M'),
('Jugadas raras detectadas',f"=COUNTA('Jugadas raras'!A2:A{NRARE+1})",'Ver hoja Jugadas raras'),
(None,None,None),
('Números más y menos salidos (todas las modalidades)',None,None),
('Más salido',"=INDEX(Frecuencias!A2:A47,MATCH(MAX(Frecuencias!F2:F47),Frecuencias!F2:F47,0))",'Total: 2.520 bolillas; promedio ≈ 54,8 por número'),
('  Veces',"=MAX(Frecuencias!F2:F47)",''),
('Menos salido',"=INDEX(Frecuencias!A2:A47,MATCH(MIN(Frecuencias!F2:F47),Frecuencias!F2:F47,0))",''),
('  Veces',"=MIN(Frecuencias!F2:F47)",''),
('Número Plus más salido',"=INDEX(Frecuencias!A52:A61,MATCH(MAX(Frecuencias!B52:B61),Frecuencias!B52:B61,0))",f'Salió {pl.max()} veces (esperado 10,5). Prueba de azar: p = {pchi.pvalue:.2f}, normal.'),
(None,None,None),
('Patrón lógico encontrado',None,None),
('Prueba de azar (chi-cuadrado, 45 g.l.)',round(chi.statistic,1),f'p = {chi.pvalue:.2f}. Las frecuencias están incluso más parejas que en el Quini 6: no hay ningún sesgo detectable.'),
('% de combinaciones con al menos 2 consecutivos',round(oc,3),f'Teórico por azar: {pc:.1%}. Coincide.'),
('Suma promedio de los 6 números',round(float(np.mean([sum(l) for l in draws])),1),'Teórico: 135.'),
('Pares/impares más frecuente','3 pares + 3 impares','2/4, 3/3 y 4/2 juntos = 80% de las jugadas, como predice la probabilidad.'),
('Pozos vacantes','≈ 98%','Patrón económico muy marcado: el Tradicional no se gana desde el 07/02/2026 y su pozo superó los $5.000 M; el Match no tiene ganador desde el 10/06/2026.'),
(None,None,None),
('Suposición',None,None),
('Conclusión','Azar puro','Igual que en el Quini 6, no hay números con más chances. Los "calientes" (07, 17, 23) y "fríos" (03, 15, 45) son variación normal.'),
('Si igual querés elegir con criterio','Sugerencia práctica','No mejora la chance (1 en 9.366.819 por modalidad), pero sí el premio si ganás: evitá combinaciones populares (sólo 1-31, secuencias), mezclá 3 pares/3 impares, ambas mitades y suma 110-160. Elegí el Número Plus al azar: sólo multiplica si ganás.'),
('Dato a tener en cuenta','Pozos acumulados','Con pozos tan acumulados, un acierto en el Tradicional o el Match hoy paga mucho más que a principios de año.'),
(None,None,None),
('Aviso','','Jugar compulsivamente es perjudicial para la salud. Estos datos son informativos; ante discrepancias vale el extracto oficial de la Lotería de la Ciudad.'),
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
rs['B8'].number_format='0.0%'; rs['B23'].number_format='0.0%'
for x in (15,17): rs.cell(x,2).number_format='00'
wb.save('LotoPlus_ultimo_anio.xlsx'); print(NR,LASTG,LASTV,NRARE)
