# One-off: wrap data fields shown in JSX with tr()
import re, sys, glob
files = glob.glob('**/*.tsx', recursive=True)
OBJ = r'(?:v|vacancy|analyzed\.vacancy|s\.vacancy|p|o|firstRec|top|r|c)'
total = 0
for f in files:
    s = open(f, encoding='utf-8').read(); o = s
    pat_title = OBJ if not f.endswith('Home.tsx') else r'(?:vacancy|firstRec)'
    s = re.sub(r'(?<!=)\{(' + pat_title + r'\.(?:title|team|location|category|text|summary|detail))\}', r'{tr(\1)}', s)
    if f.endswith('score.tsx'):
        s = s.replace('{c.label}', '{tr(c.label)}')
        s = s.replace('{s}\n', '{tr(s)}\n')
    s = re.sub(r'([\{])((?:\w+\.)?\w+)\.format\.toLowerCase\(\)\}', r'\1tr(\2.format).toLowerCase()}', s)
    s = re.sub(r'\$\{((?:\w+\.)?\w+)\.format\.toLowerCase\(\)\}', r'${tr(\1.format).toLowerCase()}', s)
    s = re.sub(r'\$\{(v|vacancy|analyzed\.vacancy)\.title\}', r'${tr(\1.title)}', s)
    s = re.sub(r'>\{s\.name\}<', '>{tr(s.name)}<', s)
    s = re.sub(r'(\n\s*)\{s\.name\}(\n)', r'\1{tr(s.name)}\2', s)
    if s != o:
        n = s.count('tr(') - o.count('tr(')
        total += n
        # import tr next to t
        m = re.search(r"import \{ ([^}]*) \} from '((?:\.\.?/)+i18n)'", s)
        names = [x.strip() for x in m.group(1).split(',')]
        if 'tr' not in names:
            names.append('tr')
            s = s.replace(m.group(0), "import { %s } from '%s'" % (', '.join(names), m.group(2)))
        open(f, 'w', encoding='utf-8').write(s)
        print(f, n)
print('total', total)
