# Makes lib/admin/mcq-template.docx, the Word template the content team downloads under Admin, Content, MCQs, Import questions.
# The example is about a triangle on purpose: it shows the format and is not teaching content.
#   python scripts/make-mcq-template.py        (needs python-docx and pillow; only when the format changes)
import io, re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from PIL import Image, ImageDraw, ImageFont

NAVY, GREY = RGBColor(0x05, 0x24, 0x5A), RGBColor(0x51, 0x5F, 0x78)
S = 2
img = Image.new("RGB", (900 * S, 460 * S), "white"); d = ImageDraw.Draw(img); font = ImageFont.truetype("arial.ttf", 30 * S)
tri = [(450 * S, 70 * S), (170 * S, 380 * S), (730 * S, 380 * S)]
d.polygon(tri, fill="#e8f1ff"); d.line(tri + [tri[0], tri[1]], fill="#0b57d9", width=7 * S, joint="curve")
for text, at in (("side 1", (205, 185)), ("side 2", (605, 185)), ("side 3", (408, 398))): d.text((at[0] * S, at[1] * S), text, font=font, fill="#05245a")
png = io.BytesIO(); img.save(png, "PNG", dpi=(300, 300)); png.seek(0)

doc = Document()
doc.core_properties.author = "CME Pakistan"; doc.core_properties.title = "CME Pakistan MCQ template"
sec = doc.sections[0]; sec.page_width, sec.page_height = Cm(21), Cm(29.7); sec.left_margin = sec.right_margin = Cm(2.2); sec.top_margin = sec.bottom_margin = Cm(2)
st = doc.styles["Normal"]; st.font.name = "Calibri"; st.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri"); st.font.size = Pt(12); st.paragraph_format.space_after = Pt(5); st.paragraph_format.line_spacing = 1.15
for name, size in (("Title", 24), ("Heading 1", 15)):
    h = doc.styles[name]; h.font.name = "Calibri"; h.font.size = Pt(size); h.font.bold = True; h.font.color.rgb = NAVY
    fonts = h.element.get_or_add_rPr().get_or_add_rFonts()
    for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"): fonts.attrib.pop(qn(a), None)
    fonts.set(qn("w:ascii"), "Calibri"); fonts.set(qn("w:hAnsi"), "Calibri")
def rule(style):  # the default Title has a line under it
    for b in style.element.findall(".//" + qn("w:pBdr")): b.getparent().remove(b)
rule(doc.styles["Title"])

doc.add_paragraph("MCQ template", style="Title")
p = doc.add_paragraph("One document for one topic. You choose the topic when you upload it."); p.runs[0].font.color.rgb = GREY
doc.add_paragraph("How to write", style="Heading 1")
for line in (
    "Copy the example below for every question and count on: Q1. Q2. Q3.",
    "Keep the words Answer, Explanation, Why others are wrong and Key point exactly as they are, each on its own line, in this order.",
    "Picture in the question: paste it between the question and option A.",
    "Diagram in the explanation: paste it inside the explanation, before “Why others are wrong”.",
    "One picture in each place. Paste it as a picture, not as shapes or a Word equation.",
    "Under “Why others are wrong” explain every option except the answer, one or two lines each.",
    "Everything above Q1 is ignored, so these notes can stay. Delete the example.",
): doc.add_paragraph(line, style="List Bullet").paragraph_format.space_after = Pt(2)
doc.add_paragraph("Example", style="Heading 1")

def field(label, text):
    p = doc.add_paragraph(); p.add_run(label).bold = True; p.add_run(text); return p
field("Q1. ", "EXAMPLE, delete this question. How many sides does a triangle have?")
for o in ("A. Two", "B. Three", "C. Four", "D. Five"): doc.add_paragraph(o).paragraph_format.space_after = Pt(1)
field("Answer: ", "B").paragraph_format.space_before = Pt(5)
field("Explanation: ", "A triangle is a closed shape with three straight sides and three corners. The diagram shows each side with its number. Write the full explanation of the correct answer here. It can have several paragraphs.")
doc.add_paragraph().add_run().add_picture(png, width=Cm(8.5))
alt = doc.inline_shapes[0]._inline.docPr; alt.set("descr", "Example diagram: a triangle with its three sides numbered"); alt.set("name", "Example diagram")
field("Why others are wrong:", "")
for o in ("A: Two straight lines cannot close a shape.", "C: A shape with four sides is a quadrilateral.", "D: A shape with five sides is a pentagon."): doc.add_paragraph(o).paragraph_format.space_after = Pt(1)
field("Key point: ", "Three straight sides make a triangle.").paragraph_format.space_before = Pt(5)
doc.save("lib/admin/mcq-template.docx")
