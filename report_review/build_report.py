from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from hashlib import sha256

ROOT = Path(r'C:\Users\yash8\Desktop\codex\dttt')
TEMPLATE = Path(r'C:\Users\yash8\Downloads\Project report format DTT.docx')
OUTPUT = ROOT / 'StudyBuddy_DTT_Project_Report_Corrected.docx'
ASSETS = ROOT / 'report_review' / 'assets'
EXPECTED_TEMPLATE_SHA = 'f8b3fb438a6519a15bec4ba246431be28a7a1b5cff026b9e854378a80882e4f1'
if sha256(TEMPLATE.read_bytes()).hexdigest() != EXPECTED_TEMPLATE_SHA:
    raise RuntimeError('The supplied report template changed; review it before editing.')

doc = Document(str(TEMPLATE))

def replace_p_text(p, text):
    runs = p.runs
    if runs:
        for r in runs[1:]:
            r.text = ''
        runs[0].text = text
    else:
        p.add_run(text)

def replace_cell_text(cell, text):
    p = cell.paragraphs[0]
    replace_p_text(p, text)
    for extra in cell.paragraphs[1:]:
        replace_p_text(extra, '')
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    return p

def set_cell_fill(cell, color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn('w:shd'))
    if shd is None:
        shd = OxmlElement('w:shd')
        tc_pr.append(shd)
    shd.set(qn('w:fill'), color)

def set_cell_margins(cell, top=90, start=100, bottom=90, end=100):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    margins = tc_pr.first_child_found_in('w:tcMar')
    if margins is None:
        margins = OxmlElement('w:tcMar')
        tc_pr.append(margins)
    for m, v in [('top',top),('start',start),('bottom',bottom),('end',end)]:
        node = margins.find(qn(f'w:{m}'))
        if node is None:
            node = OxmlElement(f'w:{m}')
            margins.append(node)
        node.set(qn('w:w'), str(v))
        node.set(qn('w:type'), 'dxa')

def add_table(headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = 'Table Grid'
    table.autofit = False
    for i, width in enumerate(widths):
        table.columns[i].width = Inches(width)
    for i, text in enumerate(headers):
        c = table.rows[0].cells[i]
        replace_cell_text(c, text)
        set_cell_fill(c, 'D9EAF7')
        set_cell_margins(c)
        for run in c.paragraphs[0].runs:
            run.bold = True
        c.width = Inches(widths[i])
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    repeat = OxmlElement('w:tblHeader')
    repeat.set(qn('w:val'), 'true')
    tr_pr.append(repeat)
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            replace_cell_text(cells[i], str(value))
            set_cell_margins(cells[i])
            cells[i].width = Inches(widths[i])
    for row in table.rows:
        for i, cell in enumerate(row.cells):
            cell.width = Inches(widths[i])
    doc.add_paragraph()
    return table

def add_hyperlink(paragraph, text, url):
    rel_id = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
    hyperlink = OxmlElement('w:hyperlink')
    hyperlink.set(qn('r:id'), rel_id)
    run = OxmlElement('w:r')
    rpr = OxmlElement('w:rPr')
    color = OxmlElement('w:color'); color.set(qn('w:val'), '0563C1'); rpr.append(color)
    underline = OxmlElement('w:u'); underline.set(qn('w:val'), 'single'); rpr.append(underline)
    run.append(rpr)
    t = OxmlElement('w:t'); t.text = text; run.append(t)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)

def add_bookmark(p, name, bookmark_id):
    start = OxmlElement('w:bookmarkStart')
    start.set(qn('w:id'), str(bookmark_id)); start.set(qn('w:name'), name)
    end = OxmlElement('w:bookmarkEnd'); end.set(qn('w:id'), str(bookmark_id))
    p._p.insert(0, start); p._p.append(end)

def add_page_ref(cell, bookmark):
    p = cell.paragraphs[0]
    replace_p_text(p, '')
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run()
    fld = r._r
    begin = OxmlElement('w:fldChar'); begin.set(qn('w:fldCharType'), 'begin'); fld.append(begin)
    instr = OxmlElement('w:instrText'); instr.set(qn('xml:space'), 'preserve'); instr.text = f' PAGEREF {bookmark} \\h '; fld.append(instr)
    separate = OxmlElement('w:fldChar'); separate.set(qn('w:fldCharType'), 'separate'); fld.append(separate)
    t = OxmlElement('w:t'); t.text = '—'; fld.append(t)
    end = OxmlElement('w:fldChar'); end.set(qn('w:fldCharType'), 'end'); fld.append(end)

def add_h1(number, title, bookmark):
    p = doc.add_paragraph(f'{number}. {title}', style='Heading 1')
    add_bookmark(p, bookmark, number)
    return p

def add_h2(title):
    return doc.add_paragraph(title, style='Heading 2')

def add_p(text, bold_lead=None):
    p = doc.add_paragraph(style='Normal')
    if bold_lead and text.startswith(bold_lead):
        p.add_run(bold_lead).bold = True
        p.add_run(text[len(bold_lead):])
    else:
        p.add_run(text)
    return p

def add_bullet(text):
    return doc.add_paragraph(text, style='List Bullet')

def add_caption(text):
    p = doc.add_paragraph(style='Caption' if 'Caption' in [s.name for s in doc.styles] else 'Normal')
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(text)
    r.italic = True
    r.font.size = Pt(9)
    return p

def add_code(lines):
    for line in lines:
        p = doc.add_paragraph(style='Normal')
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.keep_together = True
        r = p.add_run(line or ' ')
        r.font.name = 'Consolas'; r.font.size = Pt(8.5)

def add_reference(prefix, label, url=None):
    p = doc.add_paragraph(style='Normal')
    p.paragraph_format.left_indent = Inches(0.2)
    p.paragraph_format.first_line_indent = Inches(-0.2)
    p.add_run(prefix + ' ')
    if url:
        add_hyperlink(p, label, url)
    else:
        p.add_run(label)

# Fill the existing cover fields without changing their paragraph or run formatting.
cover_map = {
    'PROJECT REPORT': 'PROJECT REPORT',
    'Design Thinking Technology': 'Design Thinking Technology',
    'Project Title: [Name of the Application]': 'Project Title: StudyBuddy',
    'Submitted by: [Student Name(s) and Roll Number(s)]': 'Submitted by: Yash Kumar and Project Team',
    'Programme / Branch: [Programme]': 'Programme / Branch: B.Tech ECE',
    'Course: Design Thinking Technology': 'Course: Design Thinking Technology',
    'Faculty / Mentor: [Name]': 'Faculty / Mentor: Not provided',
    'Department: [Department Name]': 'Department: Electronics and Communication Engineering',
    'Institution: [Institution Name]': 'Institution: Wosen University',
    'Academic Year / Semester: [Year / Semester]': 'Academic Year / Semester: Year 1, Semester I',
    'Submission Date: [DD Month YYYY]': 'Submission Date: 9 December 2026',
    'TABLE OF CONTENTS': 'TABLE OF CONTENTS',
    'Design Thinking Technology': 'Design Thinking Technology',
}
for p in doc.paragraphs:
    if p.text in cover_map:
        replace_p_text(p, cover_map[p.text])

# Fill the existing contents table. Page references are Word fields linked to section bookmarks.
toc = doc.tables[0]
sections = [
    ('1','Introduction','SB_Section_1'),
    ('2','Problem Statement','SB_Section_2'),
    ('3','Objectives','SB_Section_3'),
    ('4','Design Thinking Process','SB_Section_4'),
    ('5','App Design and Development','SB_Section_5'),
    ('6','App Screenshots','SB_Section_6'),
    ('7','Testing and Results','SB_Section_7'),
    ('8','Conclusion','SB_Section_8'),
    ('9','References','SB_Section_9'),
]
for i, val in enumerate(('S. No.','Contents','Page No.')):
    replace_cell_text(toc.rows[0].cells[i], val)
for row_idx, (number, title, bookmark) in enumerate(sections, start=1):
    row = toc.rows[row_idx]
    replace_cell_text(row.cells[0], number)
    replace_cell_text(row.cells[1], title)
    add_page_ref(row.cells[2], bookmark)
    for cell in row.cells:
        set_cell_margins(cell)

# Set document metadata; the supplied template remains unchanged.
doc.core_properties.title = 'StudyBuddy Design Thinking Technology Project Report'
doc.core_properties.subject = 'Corrected project report aligned with the supplied DTT format and current repository'
doc.core_properties.author = 'StudyBuddy Project Team'
doc.core_properties.keywords = 'StudyBuddy, Design Thinking Technology, Next.js, Firebase, Gemini'

# Start report body on a new page after the template cover and contents.
doc.add_page_break()
add_h1(1, 'Introduction', 'SB_Section_1')
add_p('StudyBuddy is a student workspace built to bring semester planning and learning tools into one web application. The current project includes a public landing page, account sign-in and registration, a schedule dashboard, tasks, course resources, quizzes, a focused study room with an AI tutor, peer-mentor and opportunity screens, and profile settings.')
add_p('This corrected report describes the implementation in the StudyBuddy repository at commit a9f1f54. It replaces the earlier description of a reconstructed standalone HTML prototype. The screenshots in Section 6 were captured from the current local application on 9 December 2026; the public sample workspace uses illustrative content and is not connected to an account.')
add_h2('Project team')
add_table(['Student name','Roll number'],[
    ('Aditi Krishna Malladi','26WU0101004'),
    ('Martala Varshini','26WU0101059'),
    ('Yash Kumar','26WU0105021'),
    ('Sameer','26WU010 [incomplete in supplied report; verify]'),
    ('Chereddy Yashvitha','26WU0105006'),
],[3.6,3.1])
add_p('The university name is written as “Wosen University,” matching the supplied StudyBuddy profile. Confirm its official spelling and complete Sameer’s roll number before submission.')

add_h1(2, 'Problem Statement', 'SB_Section_2')
add_p('Students may need to move between separate tools for schedules, task lists, course notes, practice questions, and explanations. This fragmentation can make it harder to see what to study next and to keep course materials with the related topic.')
add_p('Design question: How might a first-year engineering student plan coursework, find their own course materials, and get useful study help from one accessible workspace? This is the project’s design framing. The submitted materials do not include survey results or interview records, so it is not presented as a measured research finding.')

add_h1(3, 'Objectives', 'SB_Section_3')
for item in [
    'Provide a single place to review a study schedule and organize tasks.',
    'Group course topics and study resources by subject, with private file upload and preview.',
    'Offer multi-question quizzes with clear correct and incorrect feedback and explanations.',
    'Provide a study-room tutor for step-by-step explanations, follow-up questions, and practice.',
    'Support individual accounts so profiles, course files, and tutor conversations are scoped to the signed-in student.',
    'Keep a public sample preview available without presenting it as a saved or authenticated account.',
]: add_bullet(item)

add_h1(4, 'Design Thinking Process', 'SB_Section_4')
add_p('The report uses the standard empathize, define, ideate, prototype, and test sequence to describe how the product addresses a student study-planning need. The project files document the implemented product and sample screens, but do not contain evidence of formal interviews, surveys, or participant usability sessions.')
add_h2('Empathize')
add_p('The intended users are students balancing lectures, assignments, revision, and course resources. Their needs are represented in the app through a daily schedule, priorities, subject-based resources, and study support. This is a target-user assumption rather than a result from documented interviews.')
add_h2('Define')
add_p('The design problem is to reduce the effort of switching between planning and learning tools while keeping each student’s personal information and uploaded materials private.')
add_h2('Ideate')
add_p('The solution combines a timetable and task list with courses, quizzes, a focused study room, an AI tutor, profile settings, and discovery screens for mentors and opportunities. A sample preview demonstrates the concept without requiring sign-in.')
add_h2('Prototype')
add_p('The prototype is the current Next.js web application, not the static HTML listing in the earlier report. Its routes and server APIs connect the interface to Firebase services and the Gemini tutor when the required project configuration is available.')
add_h2('Test')
add_p('The current app was rendered locally for the screenshots in this report. The repository’s latest recorded lint and production build checks passed for commit a9f1f54. No formal user-study results were supplied; Section 7 distinguishes source-level evidence from flows that still need an authenticated end-to-end test.')

add_h1(5, 'App Design and Development', 'SB_Section_5')
add_h2('Application modules')
add_table(['Module','Current purpose and implementation'],[
    ('Landing and demo','Introduces StudyBuddy and provides a clearly labeled sample workspace at /demo.'),
    ('Schedule and tasks','Shows a student planning workspace and task controls under protected app routes.'),
    ('Study room','Provides focus tools, topic navigation, saved tutor conversations, and the Gemini-powered tutor.'),
    ('Courses and resources','Organizes subjects and supports private course-file upload, listing, preview, and removal.'),
    ('Quizzes','Presents multiple-choice practice with red incorrect-answer feedback, green correct-answer feedback, and explanations.'),
    ('Mentors and opportunities','Shows discovery cards and filters. These are sample interface data; mentor booking and live opportunity feeds are not connected.'),
    ('Profile and settings','Lets signed-in users manage profile details and account settings.'),
],[1.7,5.0])
add_p('The application routes include /login, /signup, /schedule, /tasks, /study, /quizzes, /courses, /mentors, /explore, /settings, /setup, and /demo. Workspace pages are protected by the Next.js Proxy and Firebase session verification.')

add_h2('Technologies used in the current application')
add_table(['Technology','Actual role in StudyBuddy'],[
    ('Next.js 16.5 and React 19','App Router pages, server-rendered interface, and server API routes.'),
    ('TypeScript 5.7','Types for the React UI, route handlers, and application data.'),
    ('Custom CSS and Lucide React','Responsive styles, theme variables, and interface icons.'),
    ('Firebase Authentication','Email/password registration and sign-in, Google sign-in, email verification, and password reset. The current code does not use the earlier Supabase email-OTP flow.'),
    ('Cloud Firestore and Firebase Admin','User-scoped profile and app data, tutor conversation history, and server-side verification/access.'),
    ('Private course-file storage','Vercel Blob is used when configured. Firebase Cloud Storage is the fallback when its bucket is available; Firestore chunks are the final private fallback. Files are limited to 4 MB.'),
    ('Google Gemini API','The server-only /api/ai route sends tutor requests to Gemini; the default model is gemini-2.5-flash. The API key stays on the server.'),
    ('React Markdown, remark-math, KaTeX','Formats tutor responses and mathematical notation in the chat interface.'),
    ('Vercel','Hosts the Next.js application and provides private Blob storage when configured.'),
],[2.1,4.6])
add_p('The earlier report’s “HTML5, CSS3, JavaScript, Browser” table described only a separate demonstration snippet. That listing was removed because it is not the codebase used to run the submitted application. Supabase is also not the current application backend.')

add_h2('Authentication and data security')
add_p('Firebase Authentication supports email/password and Google sign-in. Email verification uses Firebase’s verification link flow; the current app does not send six-digit email OTPs. After sign-in, the app creates a five-day HTTP-only Firebase session cookie. The Next.js Proxy protects workspace routes, and server APIs verify the session before reading user data.')
add_p('Firestore data is stored beneath the signed-in user’s UID. Course-file metadata and tutor conversations are owner-scoped. Firestore rules restrict client access, while server endpoints verify the session and use Firebase Admin for protected operations. Firebase service-account material and the Gemini API key are server secrets and must not be included in client code or this report.')

add_h2('Private files and storage flow')
add_p('Each upload is associated with a course and owner. The server validates the course, file extension, and 4 MB limit, rejects duplicate names within the same course, stores file metadata in Firestore, and writes file bytes to a private backend. The primary backend is private Vercel Blob when configured; Firebase Storage and Firestore chunk storage are fallbacks. Files are retrieved through owner-checked server routes rather than public URLs.')

add_h2('AI tutor and current code')
add_p('The tutor route validates message size and mode, checks the Firebase session, and only reads an uploaded source selected by that user. For text notes, it ranks paragraphs against the question and sends only a small set of relevant excerpts; a selected PDF is sent as the selected document. Tutor history is stored per user in Firestore. Answers are generated by Gemini and should be checked against course material.')
add_p('Representative server-side Gemini request from app/api/ai/route.ts:')
add_code([
    "const key = process.env.GEMINI_API_KEY?.trim();",
    "const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';",
    "const response = await fetch(",
    "  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,",
    "  { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, ... }",
    ");",
])
add_p('The ellipsis marks request-body fields omitted for brevity; no secret value is included. The real application code and setup instructions remain in the repository, especially app/api/ai/route.ts, app/api/course-files/route.ts, proxy.ts, firestore.rules, storage.rules, and README.md.')

add_h1(6, 'App Screenshots', 'SB_Section_6')
add_p('The screenshots below are from the current local StudyBuddy application. The sample workspace is a read-only demonstration with illustrative profile, schedule, and task values; it does not prove that a signed-in user’s data was loaded.')
for file, caption in [
    ('current-landing.png','Figure 1. Current StudyBuddy landing page, captured locally on 9 December 2026.'),
    ('current-demo.png','Figure 2. Public sample workspace for Yash Kumar, captured locally on 9 December 2026. Sample values only.'),
]:
    img = ASSETS / file
    if not img.exists(): raise FileNotFoundError(img)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    picture = p.add_run().add_picture(str(img), width=Inches(6.45))
    picture._inline.docPr.set('descr', caption)
    add_caption(caption)
    if file == 'current-landing.png': doc.add_page_break()

add_h1(7, 'Testing and Results', 'SB_Section_7')
add_p('The evidence below separates checks recorded for the deployed repository from flows not re-run as part of this document correction. A passing build does not by itself verify Firebase provider configuration, private uploads, or a live Gemini response.')
add_table(['Check','Evidence','Result'],[
    ('Lint and production build','Last recorded project checks for commit a9f1f54.','Passed.'),
    ('Landing page','Rendered from localhost:3000 on 9 December 2026; Figure 1.','Rendered.'),
    ('Sample workspace','Rendered from localhost:3000/demo on 9 December 2026; Figure 2.','Rendered; sample-only data.'),
    ('Firebase sign-in and session protection','Verified in current source routes and Firebase configuration flow; no fresh account sign-in performed for this report.','Implemented; end-to-end login still requires configured Firebase providers and an account.'),
    ('Private course-file upload','Source contains ownership checks, private storage backends, duplicate-name validation, and a 4 MB limit; no new upload performed.','Implemented in code; live storage requires provider configuration.'),
    ('Gemini tutor','Source calls Gemini from the server API route; no new model response generated during report review.','Implemented in code; requires GEMINI_API_KEY in the deployment environment.'),
    ('Formal student usability study','No participant notes, survey, or measured results were included in the supplied materials.','Not claimed.'),
],[1.55,3.75,1.4])
add_p('The peer-mentor request control and opportunity listings are sample interface features, not verified booking or live-feed integrations. Students should confirm opportunities on official organizer sites. The /demo sample preview is not a saved demo account.')

add_h1(8, 'Conclusion', 'SB_Section_8')
add_p('StudyBuddy is a full-stack Next.js student workspace with Firebase authentication and data services, private course-file handling, and a server-side Gemini study tutor. This corrected report replaces the earlier reconstructed-HTML description and inaccurate technology table with details verified against the current repository. The public sample screens communicate the intended workflow, while account-specific storage and AI use depend on the corresponding Firebase, Vercel, and Gemini configuration.')
add_p('Before final submission, verify the institution’s official spelling, complete the missing roll number, update the table-of-contents page fields in Microsoft Word, and add any faculty-required user research or evaluation results that are actually available.')

add_h1(9, 'References', 'SB_Section_9')
add_reference('[1]', 'StudyBuddy source repository, commit a9f1f54; current application routes, server APIs, Firebase rules, and package manifest.')
add_reference('[2]', 'Next.js App Router documentation', 'https://nextjs.org/docs/app')
add_reference('[3]', 'Firebase Authentication documentation', 'https://firebase.google.com/docs/auth')
add_reference('[4]', 'Cloud Firestore security rules documentation', 'https://firebase.google.com/docs/firestore/security/get-started')
add_reference('[5]', 'Vercel Blob documentation', 'https://vercel.com/docs/vercel-blob')
add_reference('[6]', 'Google Gemini API documentation', 'https://ai.google.dev/gemini-api/docs')
add_reference('[7]', 'StudyBuddy README.md, project setup and deployment guide.')

# Request Word to refresh TOC page-reference fields on open; the template field values stay neutral until updated.
settings = doc.settings._element
update = settings.find(qn('w:updateFields'))
if update is None:
    update = OxmlElement('w:updateFields')
    settings.append(update)
update.set(qn('w:val'), 'true')

# Preserve template page geometry; normalize table widths to the template's 6.7-inch text area.
for sec in doc.sections:
    sec.page_width = Inches(8.5); sec.page_height = Inches(11)
    sec.top_margin = Inches(0.8); sec.bottom_margin = Inches(0.8)
    sec.left_margin = Inches(0.9); sec.right_margin = Inches(0.9)

doc.save(str(OUTPUT))
# Remove stale page/word counts inherited from the two-page blank template.
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET
TEMP_OUTPUT = OUTPUT.with_name(OUTPUT.stem + '.tmp.docx')
with ZipFile(OUTPUT, 'r') as source, ZipFile(TEMP_OUTPUT, 'w', ZIP_DEFLATED) as target:
    for entry in source.infolist():
        data = source.read(entry.filename)
        if entry.filename == 'docProps/app.xml':
            root = ET.fromstring(data)
            ns = {'ep':'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties'}
            for name in ('Pages','Words','Characters','Lines','Paragraphs'):
                node = root.find(f'ep:{name}', ns)
                if node is not None:
                    root.remove(node)
            data = ET.tostring(root, encoding='utf-8', xml_declaration=True)
        target.writestr(entry, data)
TEMP_OUTPUT.replace(OUTPUT)
print(OUTPUT)
print('saved_bytes', OUTPUT.stat().st_size)
print('paragraphs',len(doc.paragraphs),'tables',len(doc.tables),'inline_shapes',len(doc.inline_shapes))

