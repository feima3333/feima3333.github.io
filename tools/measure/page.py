"""The one page of results."""
import base64, html, statistics, subprocess, tempfile, os
T = {"zh": dict(few="每版不到 3 遍，这页只能参考，不能拿来决定上不上线。", good="没有变慢", bad="有 {n} 处变差，先别上线", flow_good="每一步都走得通", flow_bad="有 {n} 处走不通", old="上一版", new="这一版", item="看什么", speed="快不快、卡不卡", diff="差多少", worse="变差了", same="正常", unknown="没量到", wrong="出了什么问题", runs="{n} 遍里出现", before="上一版也有", none="没有报错，没有缺文件，每一步都走通了。", steps="书架变立体之前，时间花在哪", person="还要人亲手试的", turn="转屏：这次没能自动转，请手动转一下看看", pictures="长什么样", http="手机上测的是局域网里的临时网页，脚本比真实网站慢得多。只能看两版谁快，不能当真实的秒数或帧数：比如唱片在这里会显得卡，真实网站上不一定。", sim="模拟器用的是 Mac 的芯片，流不流畅看不出来，这里只看排版和流程。影子也画不准：竖屏里大片的斜铅笔线只在模拟器里有，真手机没有。", slowed="这一版是故意弄慢的，用来检查工具本身。", ms="毫秒", mid="中间值，括号里是每一遍", ran="每版 {r} 遍，共 {m} 分钟", redone="有 {n} 次没有回应，重连后重跑了", names=dict(homepage="主页", book="抽出书", ledge="桌子", records="唱片", side="横过来", upright="转回来")),
     "en": dict(few="Fewer than 3 runs each: a first look, not a reason to release or to hold back.", good="Nothing got slower", bad="{n} worse: do not release yet", flow_good="Every step works", flow_bad="{n} steps do not work", old="Last release", new="New version", item="What", speed="Speed and smoothness", diff="Difference", worse="worse", same="fine", unknown="not measured", wrong="What went wrong", runs="in {n} runs", before="also in the last release", none="No errors, no missing files, every step worked.", steps="Where the time goes before the shelf is 3D", person="Still to be tried by hand", turn="Turning the screen: it could not be done by command this time, please turn it by hand", pictures="How it looks", http="The phone was given a temporary page on the local network, where scripts run much slower than on the live site. Use this to compare two versions, not as real seconds or frame rates: the records, for one, look rougher here than they may be on the live site.", sim="The simulator uses the Mac's own chip, so it cannot show whether a phone runs smoothly. Only layout and steps are checked here. It also draws shadows wrongly: the broad slanted pencil lines are not there on a real phone.", slowed="This version was made slow on purpose, to check the tool.", ms="ms", mid="middle value, with every run in brackets", ran="{r} runs each, {m} minutes", redone="{n} visits gave no answer and were done again", names=dict(homepage="Homepage", book="Book out", ledge="Ledge", records="Records", side="On its side", upright="Upright again"))}
ZH = [("the flat picture was in view", "画面里露出了还没变立体的平面图"), ("something 3D went away", "已经立体的东西中途不见了"), ("something 3D was gone after the turn", "转屏以后，有立体的东西不见了"), ("the shelf or the steam did not come", "书架或热气一直没出来"), ("the steam did not come", "热气一直没出来"), ("the manuscript did not open", "手稿没有打开"), ("the book did not open", "书没有打开"), ("the book did not go back", "书没有放回去"), ("the pen never came", "笔一直没出来"), ("the pen did not answer", "点笔没有反应"), ("the records did not come", "唱片没有出来"), ("the record did not change", "唱片没有换成"), ("the screen did not turn back", "屏幕没有转回来"), ("the page never answered", "网页一直没有回应"), ("missing file", "缺文件"), ("the page is", "网页太宽，多出"), (" px too wide", " 像素"), ("something lies over it", "被别的东西挡住了")]
def words(text, lang):
    for a, b in ZH if lang == "zh" else []: text = text.replace(a, b)
    return text
CSS = """body{font:16px/1.6 Georgia,"Songti SC",serif;color:#2b2622;background:#f7f1e3;max-width:860px;margin:0 auto;padding:32px 20px 64px}h1{font-size:30px;font-weight:500;margin:0 0 4px;color:#2f5d3a}h1.bad,.red{color:#a3231b}h2{font-size:19px;font-weight:600;margin:36px 0 8px}p{margin:6px 0}.quiet{color:#76695a;font-size:14px}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:15px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:7px 14px 7px 0;border-bottom:1px solid #ddd0b8;vertical-align:top}th{font-weight:500;color:#76695a}td small{color:#8a7c6a;display:block}tr.red td{background:#f6dcd3}tr.red td:first-child{border-left:4px solid #a3231b;padding-left:10px}
.shots{display:flex;gap:18px;flex-wrap:wrap}.shots figure{margin:0}.shots img{height:260px;border:1px solid #cdbf a5;border-radius:6px;display:inline-block;margin-right:6px}figcaption{font-size:14px;color:#76695a}""".replace("#cdbf a5", "#cdbfa5")
def page(f, shots, limits, lang):
    t = T[lang]; e = html.escape; speed = bool(f["rows"]); mid = lambda x: statistics.median([y for y in x if y is not None]) if any(y is not None for y in x) else None
    cell = lambda x: f"<td>{mid(x):.0f}<small>({', '.join('–' if y is None else str(y) for y in x)})</small></td>" if mid(x) is not None else f"<td>{t['unknown']}</td>"
    def row(name, r):
        a, b = mid(r["old"]), mid(r["new"]); d = "" if a is None or b is None else f"{b - a:+.0f}"; bad = r["verdict"] == "red"
        return f"<tr{' class=red' if bad else ''}><td>{e(name)}</td>{cell(r['old'])}{cell(r['new'])}<td>{d}</td><td>{t['worse'] if bad else t['same'] if r['verdict'] else t['unknown']}</td></tr>"
    head = f"<div class=wide><table><tr><th>{t['item']}</th><th>{t['old']}</th><th>{t['new']}</th><th>{t['diff']}</th><th></th></tr>"
    n = f["red"]; title = (t["bad"] if speed else t["flow_bad"]).format(n=n) if n else t["good"] if speed else t["flow_good"]
    out = [f"<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>{e(title)}</title><style>{CSS}</style><h1{' class=bad' if n else ''}>{e(title)}</h1><p class=quiet>{e(f['device'])} · {f['when']} · {t['ran'].format(r=f['runs'], m=f['minutes'])}{' · ' + t['redone'].format(n=f['redone']) if f.get('redone') else ''}<br>{t['new']}: {e(f['new'])}<br>{t['old']}: {e(f['old'])}</p>"]
    if speed and f["runs"] < 3: out.append(f"<p class=red>{t['few']}</p>")
    if f["slowed"]: out.append(f"<p class=red>{t['slowed']}</p>")
    out.append(f"<h2>{t['wrong']}</h2>" + ("<ul>" + "".join(f"<li{' class=red' if w['red'] else ''}>{e(words(w['what'], lang))} <span class=quiet>{t['runs'].format(n=w['runs'])}{'，' + t['before'] if w['before'] else ''}</span></li>" for w in f["wrong"]) + "</ul>" if f["wrong"] else f"<p>{t['none']}</p>"))
    if speed:
        out.append(f"<h2>{t['speed']} <span class=quiet>{t['ms']}，{t['mid']}</span></h2>" + head + "".join(row(limits["limits"][r["key"]][lang], r) for r in f["rows"]) + "</table></div>")
        if f["steps"]: out.append(f"<h2>{t['steps']}</h2>" + head + "".join(row(r["name"][0 if lang == "zh" else 1], r) for r in f["steps"]) + "</table></div>")
    if shots:
        out.append(f"<h2>{t['pictures']}</h2><p class=quiet>{t['old']} / {t['new']}</p><div class=shots>")
        for name, both in shots.items():
            out.append("<figure>")
            for v in ("old", "new"):
                if v not in both: continue
                small = tempfile.mktemp(suffix=".jpg"); turn = ["-r", "270"] if name == "side" else []
                subprocess.run(["sips", "-Z", "640", *turn, "-s", "format", "jpeg", both[v], "--out", small], capture_output=True); out.append(f"<img alt='' src='data:image/jpeg;base64,{base64.b64encode(open(small, 'rb').read()).decode()}'>"); os.remove(small)
            out.append(f"<figcaption>{t['names'].get(name, name)}</figcaption></figure>")
        out.append("</div>")
    out.append(f"<h2>{t['person']}</h2><ul>" + "".join(f"<li>{e(x)}</li>" for x in limits["person"][lang] + ([t["turn"]] if f["kind"] != "mac" and not f["turned"] else [])) + "</ul>")
    if f["kind"] == "iphone": out.append(f"<p class=quiet>{t['http']}</p>")
    if f["kind"] == "simulator": out.append(f"<p class=quiet>{t['sim']}</p>")
    return "\n".join(out)
