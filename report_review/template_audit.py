from docx import Document
from zipfile import ZipFile
from pathlib import Path
from hashlib import sha256
from docx.oxml.ns import qn
for path in [Path(r'C:\Users\yash8\Downloads\Project report format DTT.docx'), Path(r'C:\Users\yash8\Downloads\report dt.docx')]:
 d=Document(path)
 print('\nFILE',path.name,'sha256',sha256(path.read_bytes()).hexdigest())
 print('styles:')
 for name in ['Normal','Title','Heading 1','Heading 2','Heading 3','List Bullet','List Number']:
  try:
   st=d.styles[name]; f=st.font; pf=st.paragraph_format
   print(name,'font=',f.name,'size=',f.size.pt if f.size else None,'bold=',f.bold,'color=',f.color.rgb if f.color else None,'spaceBefore=',pf.space_before.pt if pf.space_before else None,'spaceAfter=',pf.space_after.pt if pf.space_after else None,'line=',pf.line_spacing,'keep=',pf.keep_with_next)
  except Exception as e: print(name,'missing',str(e))
 for i,t in enumerate(d.tables):
  print('table',i,'style=',t.style.name if t.style else None,'width=',t.autofit,'rows',len(t.rows),'cols',len(t.columns))
  for j,c in enumerate(t.rows[0].cells):
   print(' header-cell',j,'width',c.width.inches if c.width else None,'text',repr(c.text[:35]))
 with ZipFile(path) as z:
  app=z.read('docProps/app.xml').decode('utf-8','replace') if 'docProps/app.xml' in z.namelist() else ''
  print('app.xml',app[:500])
  print('body pagebreak count',z.read('word/document.xml').count(b'w:type="page"'))
