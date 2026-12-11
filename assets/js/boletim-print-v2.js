/* Impressão alternativa do boletim — não altera o modelo clássico. */
(() => {
    'use strict';
    const button = document.getElementById('printPdfBtnV2');
    if (!button) return;

    const css = `
        @page { size: A4 portrait; margin: 9mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #172b40; background: white; font: 10pt/1.35 Arial, Helvetica, sans-serif; }
        .sheet { break-after: page; }
        .sheet:last-child { break-after: auto; }
        .head { display: flex; align-items: center; gap: 4mm; border-bottom: 1mm solid #173e67; padding-bottom: 3mm; margin-bottom: 3mm; }
        .identity { flex: 1; min-width: 0; }
        .brand { font-size: 8pt; font-weight: bold; letter-spacing: .07em; color: #315e87; margin: 0 0 1mm; }
        h1 { font-size: 25pt; line-height: 1.08; color: #163c65; margin: 0 0 1mm; }
        .subtitle { color: #45586b; font-size: 9pt; margin: 0; overflow-wrap: anywhere; }
        .logo { max-width: 24mm; max-height: 17mm; object-fit: contain; }
        .metric { border: 1px solid #a4b8ca; border-radius: 2mm; padding: 2mm 3mm; text-align: center; min-width: 25mm; }
        .metric strong { display: block; color: #163c65; font-size: 19pt; line-height: 1; }
        .metric span { font-size: 8pt; }
        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        th { color: #163c65; background: #edf2f7; padding: 1.5mm 0; font-size: 9pt; border: 1px solid #a8b8c7; }
        td { vertical-align: top; height: 16mm; border: 1px solid #c6d0da; padding: 1.2mm 1.4mm; overflow-wrap: anywhere; }
        tr { break-inside: avoid; }
        td.empty { background: #f5f6f8; }
        td.weekend .daynum { color: #657181; }
        .daynum { font-weight: bold; font-size: 12pt; line-height: 1.1; display: block; margin-bottom: .8mm; }
        .markers { display: flex; flex-wrap: wrap; align-items: flex-start; gap: .7mm; }
        .marker { display: inline-block; border: 1px solid; border-left-width: 1mm; border-radius: 1mm; padding: .2mm .8mm; font-size: 8pt; line-height: 1.15; font-weight: bold; color: #172b40; }
        .off { display: block; font-size: 8pt; color: #475569; margin: .5mm 0; }
        .short { display: block; font-size: 8pt; margin-top: .7mm; line-height: 1.15; }
        .key { margin: 1.5mm 0 3mm; color: #45586b; font-size: 8.5pt; }
        h2 { font-size: 11.5pt; color: #163c65; border-bottom: 1px solid #a8b8c7; padding-bottom: 1mm; margin: 3mm 0 1.8mm; break-after: avoid; }
        .entries { columns: 2; column-gap: 5mm; }
        .entry { display: flex; align-items: flex-start; gap: 1.5mm; padding: 1.2mm 0; border-bottom: 1px solid #e2e7ec; break-inside: avoid; }
        .entry .marker { flex: 0 0 auto; margin-top: .35mm; }
        .entry div { min-width: 0; overflow-wrap: anywhere; }
        .date { font-size: 8.5pt; font-weight: bold; color: #305d88; display: block; }
        .eventtext { display: block; font-size: 10pt; white-space: pre-wrap; }
        .notes { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 10pt; margin: 0; }
        .foot { border-top: 1px solid #a8b8c7; margin-top: 3mm; padding-top: 1.5mm; color: #45586b; font-size: 8pt; break-inside: avoid; display: flex; justify-content: space-between; gap: 3mm; }
        .screenbar { padding: 10px; text-align: center; background: #edf2f7; }
        .screenbar button { padding: 8px 18px; font: inherit; cursor: pointer; }
        @media screen { .sheet { max-width: 192mm; margin: 15px auto; padding: 9mm; border: 1px solid #c6d0da; box-sizing: content-box; } }
        @media print { .screenbar { display: none; } }
        body, .marker, th, td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    `;

    function el(doc, tag, cls, value) {
        const node = doc.createElement(tag);
        if (cls) node.className = cls;
        if (value !== undefined) node.textContent = value;
        return node;
    }
    function dateLabel(day, month) {
        return String(day).padStart(2, '0') + '/' + String(month + 1).padStart(2, '0');
    }
    function safeColor(value, fallback) {
        return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value || '') ? value : fallback;
    }

    // Referências alfabéticas: A, B, ..., Z, AA, AB, ... (reiniciadas a cada mês).
    function agendaLetter(index) {
        let n = index + 1;
        let label = '';
        while (n > 0) {
            n--;
            label = String.fromCharCode(65 + n % 26) + label;
            n = Math.floor(n / 26);
        }
        return label;
    }

    // Agrupa ocorrências idênticas em dias consecutivos; a agenda exibe o texto integral.
    function collectMonth(year, monthIndex) {
        const entries = [], byDay = new Map(), latest = new Map(), nonSchool = new Set();
        for (let day = 1; day <= getDaysInMonth(year, monthIndex); day++) {
            const dayEvents = events[formatDate(year, monthIndex, day)] || [];
            const seen = new Set();
            for (const event of dayEvents) {
                if (event.text === nonSchoolDayCheckbox.value) { nonSchool.add(day); continue; }
                const color = event.color || 'green';
                const custom = color === 'custom' ? safeColor(event.customColor, safeColor(customSelectedEventColor, '#1f8eed')) : '';
                const raw = String(event.text || '').trim();
                if (!raw) continue;
                const label = color === 'holiday' ? 'Feriado: ' + raw.replace(/^Feriado:?\s*/i, '') : raw;
                const key = JSON.stringify([label, color, custom]);
                if (seen.has(key)) continue;
                seen.add(key);
                let entry = latest.get(key);
                if (!entry || entry.end !== day - 1) {
                    entry = { id: agendaLetter(entries.length), label, color, custom, start: day, end: day };
                    entries.push(entry);
                    latest.set(key, entry);
                } else { entry.end = day; }
                if (!byDay.has(day)) byDay.set(day, []);
                byDay.get(day).push(entry);
            }
        }
        return { entries, byDay, nonSchool };
    }

    function marker(doc, entry, palette) {
        const node = el(doc, 'span', 'marker', entry.id);
        const colors = entry.color === 'custom'
            ? { border: entry.custom, bg: mixHexWithWhite(entry.custom, printColorIntensity) }
            : (Object.prototype.hasOwnProperty.call(palette, entry.color) ? palette[entry.color] : palette.green);
        node.style.borderColor = colors.border;
        node.style.backgroundColor = printBorderOnly ? '#ffffff' : colors.bg;
        return node;
    }

    function buildMonth(doc, month, palette, label, logo, index, total) {
        const { year, monthIndex, name } = month;
        const { entries, byDay, nonSchool } = collectMonth(year, monthIndex);
        const page = el(doc, 'section', 'sheet');
        const header = el(doc, 'header', 'head');
        const identity = el(doc, 'div', 'identity');
        identity.append(el(doc, 'p', 'brand', 'ENSPS • BOLETIM INFORMATIVO'),
            el(doc, 'h1', '', name.charAt(0).toUpperCase() + name.slice(1) + ' ' + year),
            el(doc, 'p', 'subtitle', label));
        const metric = el(doc, 'div', 'metric');
        metric.append(el(doc, 'strong', '', calculateSchoolDays(year, monthIndex)), el(doc, 'span', '', 'Dias letivos'));
        header.append(identity, metric);
        if (logo) { const img = el(doc, 'img', 'logo'); img.src = logo; img.alt = 'Logo ENSPS'; header.append(img); }
        page.append(header);

        const table = el(doc, 'table');
        const head = table.createTHead().insertRow();
        for (const name of ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']) {
            const th = el(doc, 'th', '', name); th.scope = 'col'; head.append(th);
        }
        const tbody = table.createTBody();
        const first = getFirstDayOfMonth(year, monthIndex);
        const last = getDaysInMonth(year, monthIndex);
        const slots = Math.ceil((first + last) / 7) * 7;
        for (let slot = 0; slot < slots; slot++) {
            if (slot % 7 === 0) tbody.insertRow();
            const cell = tbody.rows[tbody.rows.length - 1].insertCell();
            const day = slot - first + 1;
            if (day < 1 || day > last) { cell.className = 'empty'; continue; }
            if (slot % 7 === 0 || slot % 7 === 6) cell.classList.add('weekend');
            cell.append(el(doc, 'span', 'daynum', day));
            const refs = byDay.get(day) || [];
            if (refs.some(e => e.color === 'holiday')) cell.style.borderBottom = '1mm solid #b52636';
            if (nonSchool.has(day)) cell.append(el(doc, 'span', 'off', 'Não letivo'));
            if (refs.length) {
                const markers = el(doc, 'div', 'markers');
                for (const entry of refs) markers.append(marker(doc, entry, palette));
                cell.append(markers);
                if (refs.length === 1 && refs[0].label.length <= 36) {
                    const short = el(doc, 'span', 'short', refs[0].label);
                    if (boldEventText) short.style.fontWeight = 'bold';
                    cell.append(short);
                }
            }
        }
        page.append(table);
        page.append(el(doc, 'p', 'key', 'As letras coloridas identificam as atividades na agenda abaixo. Dias não letivos são indicados na grade.'));
        page.append(el(doc, 'h2', '', 'Agenda do mês'));
        if (entries.length) {
            const list = el(doc, 'div', 'entries');
            for (const entry of entries) {
                const row = el(doc, 'div', 'entry');
                const info = el(doc, 'div');
                const date = dateLabel(entry.start, monthIndex) + (entry.end !== entry.start ? ' a ' + dateLabel(entry.end, monthIndex) : '');
                const eventText = el(doc, 'span', 'eventtext', entry.label);
                if (boldEventText) eventText.style.fontWeight = 'bold';
                info.append(el(doc, 'span', 'date', date), eventText);
                row.append(marker(doc, entry, palette), info);
                list.append(row);
            }
            page.append(list);
        } else page.append(el(doc, 'p', 'notes', 'Nenhuma atividade registrada neste mês.'));

        const monthKey = year + '-' + String(monthIndex + 1).padStart(2, '0');
        const notes = String(monthNotes[monthKey] || '');
        if (notes.trim()) page.append(el(doc, 'h2', '', 'Observações'), el(doc, 'p', 'notes', notes));
        const footer = el(doc, 'footer', 'foot');
        footer.append(el(doc, 'span', '', 'Escola Nossa Senhora do Perpétuo Socorro'), el(doc, 'span', '', 'Mês ' + (index + 1) + ' de ' + total));
        page.append(footer);
        return page;
    }

    button.addEventListener('click', async () => {
        const win = window.open('', '_blank');
        if (!win) { alert('Permita a abertura da janela de impressão para gerar o boletim.'); return; }
        try {
            const doc = win.document;
            doc.open();
            doc.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Boletim ENSPS - Design 2.0</title></head><body></body></html>');
            doc.close();
            doc.head.append(el(doc, 'style', '', css));
            const bar = el(doc, 'div', 'screenbar');
            const print = el(doc, 'button', '', 'Imprimir / Salvar PDF');
            print.type = 'button';
            print.addEventListener('click', () => win.print());
            bar.append(print);
            doc.body.append(bar);
            const label = getCalendarLabel(getActiveCalendar());
            const palette = getPrintPalette(printColorIntensity);
            const logo = sessionFooterLogo || defaultLogoUrl;
            allMonths.forEach((month, i) => doc.body.append(buildMonth(doc, month, palette, label, logo, i, allMonths.length)));
            await Promise.all(Array.from(doc.images, img => typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()));
            if (doc.fonts) await doc.fonts.ready;
            if (!win.closed) { win.focus(); win.print(); }
        } catch (error) {
            console.error('Impressão Design 2.0:', error);
            if (!win.closed) win.close();
            alert('Não foi possível gerar o Design 2.0. O modelo original continua disponível.');
        }
    });
})();
