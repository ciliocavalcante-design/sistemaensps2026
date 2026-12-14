/* Design 3.0 — impressão A4 de um mês por folha, com grade uniforme e flags opcionais. */
(() => {
    'use strict';
    const button = document.getElementById('printPdfBtnV3');
    if (!button) return;

    const css = `
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; }
        body { color: #172b40; background: white; font: 10pt/1.3 Arial, Helvetica, sans-serif; }
        .sheet { width: 192mm; margin: 0 auto; break-after: page; page-break-after: always; }
        .sheet:last-child { break-after: auto; page-break-after: auto; }
        .sheet-content { width: 192mm; margin: 0 auto; }
        .head { display: flex; align-items: center; gap: 3mm; border-bottom: .8mm solid #173e67; padding-bottom: 2.5mm; margin-bottom: 2.5mm; }
        .identity { flex: 1; min-width: 0; }
        .brand { font-size: 8pt; font-weight: bold; letter-spacing: .07em; color: #315e87; margin: 0 0 .7mm; }
        h1 { font-size: 23pt; line-height: 1.06; color: #163c65; margin: 0 0 .7mm; }
        .subtitle { color: #45586b; font-size: 9pt; margin: 0; overflow-wrap: anywhere; }
        .logo { max-width: 23mm; max-height: 16mm; object-fit: contain; }
        .metric { border: 1px solid #a4b8ca; border-radius: 2mm; padding: 2mm 3mm; text-align: center; min-width: 24mm; }
        .metric strong { display: block; color: #163c65; font-size: 18pt; line-height: 1; }
        .metric span { font-size: 8pt; }
        table { width: 100%; table-layout: fixed; border-collapse: collapse; }
        th { color: #163c65; background: #edf2f7; padding: 1.3mm 0; font-size: 9pt; border: 1px solid #a8b8c7; }
        td { vertical-align: top; border: 1px solid #c6d0da; padding: 0; overflow-wrap: anywhere; }
        tr { break-inside: avoid; }
        td.empty { background: #f5f6f8; }
        .cell-inner { height: 20mm; padding: 1.1mm 1.4mm; overflow: hidden; }
        tr.sparse .cell-inner { height: 10mm; }
        td.weekend .daynum { color: #657181; }
        .day-head { display: flex; align-items: flex-start; gap: 1.2mm; margin-bottom: .7mm; min-height: 4.5mm; }
        .daynum { font-weight: bold; font-size: 12pt; line-height: 1.1; flex: 0 0 auto; }
        .markers { display: flex; flex-wrap: wrap; align-items: center; gap: .55mm; min-width: 0; }
        .day-head .marker { font-size: 8pt; padding: .18mm .65mm; min-width: 3.9mm; }
        .marker { display: inline-block; min-width: 4mm; text-align: center; border: 1px solid; border-left-width: .8mm; border-radius: 1mm; padding: .25mm .8mm; font-size: 8.5pt; line-height: 1.15; font-weight: bold; color: #172b40; white-space: nowrap; }
        body.flags-live .marker { color: #fff !important; background-color: var(--flag-color) !important; border-color: var(--flag-color) !important; border-left-width: 1px; text-shadow: 0 .4px .7px rgba(0,0,0,.5); }
        body.flags-live .marker.flag-light { -webkit-text-stroke: .3px #26313b; paint-order: stroke fill; text-shadow: -.45px 0 #26313b, .45px 0 #26313b, 0 -.45px #26313b, 0 .45px #26313b; }
        .off { display: block; font-size: 8pt; color: #475569; margin: .4mm 0; }
        .cell-events { display: flex; flex-direction: column; gap: .55mm; font-size: 8.2pt; line-height: 1.12; min-width: 0; }
        .short { min-width: 0; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; }
        .cell-events.multiple .short { -webkit-line-clamp: 2; }
        .cell-events.multiple .short + .short { border-top: 1px solid #e2e7ec; padding-top: .4mm; }
        .key { margin: 1.2mm 0 2mm; color: #45586b; font-size: 8pt; }
        h2 { font-size: 11pt; color: #163c65; border-bottom: 1px solid #a8b8c7; padding-bottom: .8mm; margin: 2mm 0 1.3mm; break-after: avoid; }
        .entries { columns: 2; column-gap: 4mm; }
        .entry { display: flex; align-items: flex-start; gap: 1.3mm; padding: .8mm 0; border-bottom: 1px solid #e2e7ec; break-inside: avoid; }
        .entry .marker { flex: 0 0 auto; margin-top: .2mm; }
        .entry div { min-width: 0; overflow-wrap: anywhere; }
        .date { font-size: 8.5pt; font-weight: bold; color: #305d88; display: block; }
        .eventtext { display: block; font-size: 9.5pt; line-height: 1.23; white-space: pre-wrap; }
        .notes { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 9pt; margin: 0; }
        .foot { border-top: 1px solid #a8b8c7; margin-top: 2mm; padding-top: 1mm; color: #45586b; font-size: 8pt; break-inside: avoid; display: flex; justify-content: space-between; gap: 3mm; }
        .screenbar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; padding: 10px; background: #edf2f7; }
        .screenbar button { padding: 8px 18px; font: inherit; cursor: pointer; color: white; background: #163c65; border: 0; border-radius: 6px; }
        .screenbar label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: bold; }
        .fit-warning { max-width: 100%; font-size: 9pt; color: #92400e; }
        @media screen { body { background: #e8edf3; } .sheet { margin: 12px auto; background: white; min-height: 279mm; outline: 1px solid #c6d0da; } .sheet-content { padding-top: 0; } }
        @media print { .screenbar { display: none !important; } .sheet { width: 192mm; margin: 0 auto; } }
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

    // Usa a cor real do evento, sem misturar com branco ou escurecer a tonalidade.
    const vividColors = {
        green: '#19A84B', pink: '#EA3185', yellow: '#FFD000',
        blue: '#087CFF', purple: '#7439CB', orange: '#FF7900',
        holiday: '#E62C40', nonSchool: '#6C757D'
    };
    function lightFlag(hex) {
        const clean = safeColor(hex, '#315e87').slice(1);
        const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
        const rgb = [0,2,4].map(i => parseInt(full.slice(i,i+2),16)/255);
        const lum = rgb.map(v => v <= .04045 ? v/12.92 : Math.pow((v+.055)/1.055,2.4)).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
        return 1.05/(lum+.05) < 4.5;
    }

    function marker(doc, entry, palette) {
        const node = el(doc, 'span', 'marker', entry.id);
        const colors = entry.color === 'custom'
            ? { border: entry.custom, bg: mixHexWithWhite(entry.custom, printColorIntensity) }
            : (Object.prototype.hasOwnProperty.call(palette, entry.color) ? palette[entry.color] : palette.green);
        const vivid = entry.color === 'custom' ? entry.custom : (Object.prototype.hasOwnProperty.call(vividColors, entry.color) ? vividColors[entry.color] : colors.border);
        node.style.setProperty('--flag-color', vivid);
        if (lightFlag(vivid)) node.classList.add('flag-light');
        node.style.borderColor = colors.border;
        node.style.backgroundColor = printBorderOnly ? '#ffffff' : colors.bg;
        return node;
    }

    function buildMonth(doc, month, palette, label, logo, index, total) {
        const { year, monthIndex, name } = month;
        const { entries, byDay, nonSchool } = collectMonth(year, monthIndex);
        const sheet = el(doc, 'section', 'sheet');
        const page = el(doc, 'div', 'sheet-content');
        sheet.append(page);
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
            const inner = el(doc, 'div', 'cell-inner');
            cell.append(inner);
            if (day < 1 || day > last) { cell.className = 'empty'; continue; }
            if (slot % 7 === 0 || slot % 7 === 6) cell.classList.add('weekend');
            const dayHead = el(doc, 'div', 'day-head');
            dayHead.append(el(doc, 'span', 'daynum', day));
            const refs = byDay.get(day) || [];
            if (refs.some(e => e.color === 'holiday')) cell.style.borderBottom = '1mm solid #b52636';
            if (refs.length) {
                const markers = el(doc, 'div', 'markers');
                for (const entry of refs) markers.append(marker(doc, entry, palette));
                dayHead.append(markers);
            }
            inner.append(dayHead);
            if (nonSchool.has(day)) inner.append(el(doc, 'span', 'off', 'Não letivo'));
            if (refs.length) {
                const texts = el(doc, 'div', refs.length > 1 ? 'cell-events multiple' : 'cell-events');
                for (const entry of refs) {
                    // Mostra texto mesmo em eventos extensos; a agenda conserva o texto original integral.
                    const compact = entry.label
                        .replace(/\s*\([1-4]ª Etapa\)/gi, '')
                        .replace(/\(Registrar como Letivo\)/gi, '(Letivo)')
                        .replace(/Avaliaç(ão|ões)/gi, 'Av.')
                        .replace(/Bimestral/gi, 'Bim.');
                    const short = el(doc, 'span', 'short', compact);
                    short.title = entry.label;
                    if (boldEventText) short.style.fontWeight = 'bold';
                    texts.append(short);
                }
                inner.append(texts);
            }
        }
        // Só reduz a última semana se tiver até dois dias reais e nenhuma atividade.
        const remaining = (first + last) % 7;
        if (remaining > 0 && remaining <= 2) {
            const days = Array.from({length: remaining}, (_, i) => last - remaining + 1 + i);
            if (days.every(day => !byDay.has(day) && !nonSchool.has(day))) tbody.rows[tbody.rows.length - 1].classList.add('sparse');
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
        footer.append(el(doc, 'span', '', 'Escola Nossa Senhora do Perpétuo Socorro'));
        page.append(footer);
        return sheet;
    }

    // Mede cada folha na largura real do papel, reduzindo proporcionalmente apenas se necessário.
    // O limite de 278mm deixa folga para arredondamento do navegador na área útil A4 de 281mm.
    function fitCellTexts(doc) {
        doc.querySelectorAll('.cell-inner').forEach(cell => {
            const text = cell.querySelector('.cell-events');
            if (!text) return;
            const style = doc.defaultView.getComputedStyle(cell);
            // Mede a caixa em coordenadas do próprio elemento, antes do zoom da folha.
            const available = cell.getBoundingClientRect().bottom - parseFloat(style.paddingBottom || 0) - text.getBoundingClientRect().top;
            const room = Math.max(0, available);
            let size = 8.2;
            text.style.fontSize = size + 'pt';
            const shorts = Array.from(text.querySelectorAll('.short'));
            const clamp = shorts.length === 1 ? 5 : 2;
            shorts.forEach(node => node.style.webkitLineClamp = String(clamp));
            while ((text.getBoundingClientRect().height > room + .5 || shorts.some(node => node.scrollHeight > node.clientHeight + 1)) && size > 7.1) {
                size -= .2;
                text.style.fontSize = size + 'pt';
            }
            let lines = clamp;
            while (text.getBoundingClientRect().height > room + .5 && lines > 1) {
                lines--;
                shorts.forEach(node => node.style.webkitLineClamp = String(lines));
            }
        });
    }

    function fitSheets(doc, warning) {
        const gauge = el(doc, 'div');
        gauge.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:1px;height:278mm;';
        doc.body.append(gauge);
        const limit = gauge.getBoundingClientRect().height;
        gauge.remove();
        let dense = 0;
        doc.querySelectorAll('.sheet-content').forEach(content => { content.style.zoom = '1'; });
        fitCellTexts(doc);
        doc.querySelectorAll('.sheet-content').forEach(content => {
            const natural = content.getBoundingClientRect().height;
            const factor = natural > limit ? Math.min(1, (limit - 2) / natural) : 1;
            if (factor < .85) dense++;
            content.style.zoom = String(factor);
        });
        warning.textContent = dense ? 'Alguns meses têm muitos eventos: a escala foi reduzida para caber em uma folha.' : '';
    }

    button.addEventListener('click', async () => {
        const win = window.open('', '_blank');
        if (!win) { alert('Permita a abertura da janela de impressão para gerar o boletim.'); return; }
        try {
            const doc = win.document;
            doc.open();
            doc.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Boletim ENSPS - Design 3.0</title></head><body></body></html>');
            doc.close();
            doc.head.append(el(doc, 'style', '', css));
            const bar = el(doc, 'div', 'screenbar');
            const print = el(doc, 'button', '', 'Imprimir / Salvar PDF');
            print.type = 'button';
            const toggle = el(doc, 'input');
            toggle.type = 'checkbox';
            toggle.checked = true;
            const toggleLabel = el(doc, 'label');
            toggleLabel.append(toggle, doc.createTextNode('Flags vivas'));
            const warning = el(doc, 'span', 'fit-warning');
            doc.body.classList.toggle('flags-live', toggle.checked);
            toggle.addEventListener('change', () => {
                doc.body.classList.toggle('flags-live', toggle.checked);
                fitSheets(doc, warning);
            });
            print.addEventListener('click', () => { fitSheets(doc, warning); win.print(); });
            bar.append(toggleLabel, print, warning);
            doc.body.append(bar);
            const label = getCalendarLabel(getActiveCalendar());
            const palette = getPrintPalette(printColorIntensity);
            const logo = sessionFooterLogo || defaultLogoUrl;
            allMonths.forEach((month, i) => doc.body.append(buildMonth(doc, month, palette, label, logo, i, allMonths.length)));
            await Promise.all(Array.from(doc.images, img => typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()));
            if (doc.fonts) await doc.fonts.ready;
            if (!win.closed) {
                fitSheets(doc, warning);
                win.addEventListener('beforeprint', () => fitSheets(doc, warning));
                win.focus();
            }
        } catch (error) {
            console.error('Impressão Design 3.0:', error);
            if (!win.closed) win.close();
            alert('Não foi possível gerar o Design 3.0. O modelo original continua disponível.');
        }
    });
})();
