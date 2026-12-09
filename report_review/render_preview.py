from pathlib import Path
import pypdfium2 as pdfium
source=Path(r'report_review\report-preview.pdf')
out=Path(r'report_review\preview_pages'); out.mkdir(exist_ok=True)
pdf=pdfium.PdfDocument(source)
print('preview page count:',len(pdf))
for i,page in enumerate(pdf,1):
    img=page.render(scale=1.45).to_pil()
    path=out/f'page-{i:02}.png'
    img.save(path)
    print(path, img.size)
