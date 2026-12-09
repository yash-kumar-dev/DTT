from docx import Document
from docx.oxml.ns import qn
from pathlib import Path
from docx.text.paragraph import Paragraph
from docx.table import Table
from html import escape
import base64

root=Path(r'C:\Users\yash8\Desktop\codex\dttt')
source=root/'StudyBuddy_DTT_Project_Report_Corrected.docx'
out=root/'report_review'/'report-preview.html'
doc=Document(source)
html=[]
html.append('''<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:letter;margin:.8in .9in}*{box-sizing:border-box}body{font:11pt Calibri,Arial,sans-serif;color:#222;background:white;margin:0;line-height:1.15}h1{font-size:14pt;color:#365F91;margin:24pt 0 7pt;break-after:avoid}h2{font-size:13pt;color:#4F81BD;margin:10pt 0 5pt;break-after:avoid}p{margin:0 0 6pt}p.center{text-align:center}.pagebreak{break-before:page;height:0}ul{margin:0 0 6pt;padding-left:26pt}li{margin:0 0 3pt}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:5pt 0 8pt;font-size:10pt}td,th{border:1px solid #555;padding:5pt;vertical-align:top;overflow-wrap:anywhere}th{background:#D9EAF7;text-align:left}figure{margin:4pt 0 5pt;text-align:center;break-inside:avoid}figure img{width:6.45in;height:auto;max-height:5.5in;object-fit:contain}figcaption{font-size:9pt;font-style:italic;margin-top:4pt;text-align:center}pre{font:8.5pt Consolas,monospace;white-space:pre-wrap;margin:0 0 1pt}.cover{text-align:center;font-weight:bold;font-size:16pt;margin:0 0 10pt}.small{font-size:10pt;color:#444}a{color:#0563C1}
</style></head><body>''')
def text_of(p):
    return ''.join(t.text or '' for t in p._p.xpath('.//w:t'))
def para_html(p):
    if p._p.xpath('.//w:br[@w:type="page"]'):
        return '<div class="pagebreak"></div>'
    blips=p._p.xpath('.//a:blip')
    if blips:
        rid=blips[0].get(qn('r:embed'))
        part=doc.part.related_parts[rid]
        mime=part.content_type or 'image/png'
        uri='data:'+mime+';base64,'+base64.b64encode(part.blob).decode('ascii')
        pr=p._p.xpath('.//wp:docPr')
        alt=pr[0].get('descr','StudyBuddy interface screenshot') if pr else 'StudyBuddy interface screenshot'
        return f'<figure><img src="{uri}" alt="{escape(alt)}"></figure>'
    txt=escape(text_of(p)).replace('\n','<br>')
    style=p.style.name if p.style else 'Normal'
    if style=='Heading 1': return f'<h1>{txt}</h1>'
    if style=='Heading 2': return f'<h2>{txt}</h2>'
    if style=='List Bullet': return f'<ul><li>{txt}</li></ul>'
    if style=='Caption': return f'<figcaption>{txt}</figcaption>'
    if any(r.font.name=='Consolas' for r in p.runs): return f'<pre>{txt}</pre>'
    if p.alignment==1: return f'<p class="center">{txt}</p>'
    return f'<p>{txt}</p>'
def table_html(t):
    rows=[]
    for ri,row in enumerate(t.rows):
        cells=[]
        for cell in row.cells:
            content='<br>'.join(escape(text_of(p)) for p in cell.paragraphs)
            cells.append(('<th>'+content+'</th>') if ri==0 else ('<td>'+content+'</td>'))
        rows.append('<tr>'+''.join(cells)+'</tr>')
    return '<table>'+''.join(rows)+'</table>'
for child in doc.element.body.iterchildren():
    if child.tag==qn('w:p'):
        html.append(para_html(Paragraph(child,doc)))
    elif child.tag==qn('w:tbl'):
        html.append(table_html(Table(child,doc)))
html.append('</body></html>')
out.write_text(''.join(html),encoding='utf-8')
print('preview',out,'chars',out.stat().st_size)
print('headings',[p.text for p in doc.paragraphs if p.style and p.style.name=='Heading 1'])
print('placeholder_hits',sum(x in ''.join([p.text for p in doc.paragraphs]) for x in ['[Name of the Application]','[Programme]','prototype testing checklist','complete HTML, CSS and JavaScript code']))
print('tables',[(len(t.rows),len(t.columns)) for t in doc.tables],'images',len(doc.inline_shapes))
