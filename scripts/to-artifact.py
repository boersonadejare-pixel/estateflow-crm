"""Turns dist/index.html into a page fragment for hosts that supply their own <html> skeleton."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / "dist/index.html").read_text()
script = re.search(r'<script type="module" crossorigin>.*?</script>', html, re.S).group(0)
style = re.search(r'<style rel="stylesheet" crossorigin>.*?</style>', html, re.S).group(0)
head = """<title>EstateFlow CRM</title>
<meta name="claude:search" content="A real estate agency CRM demo with a dashboard, leads, contacts, property listings, a deal pipeline board, appointments, tasks and reports. Navy and white SaaS layout with sample Lagos data in naira.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap">
"""
(root / "dist/estateflow.html").write_text(head + style + '\n<div id="root"></div>\n' + script.replace(" crossorigin", ""))
