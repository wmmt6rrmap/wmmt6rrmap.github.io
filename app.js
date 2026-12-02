(() => {
  'use strict';
  const data = window.W6R_PUBLIC_ROUTES;
  if (!data || data.version !== 1 || !Array.isArray(data.routes)) return;
  const $ = id => document.getElementById(id);
  const originNames = { original: '原始路线', extension47: '扩展路线', newStart137: '实验新起点' };
  const maps = new Map(data.maps.map(map => [map.id, map.name]));
  const state = { map: 'all', origin: 'all', query: '', page: 1, size: 12, selected: null };
  const ns = 'http://www.w3.org/2000/svg';
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  let previousFocus = null;
  let clipCount = 0;
  function element(tag, text, className) { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; }
  function svg(tag, attrs, text) { const el = document.createElementNS(ns, tag); for (const [k,v] of Object.entries(attrs || {})) el.setAttribute(k, String(v)); if (text != null) el.textContent = text; return el; }
  const f1 = n => n.toFixed(1);
  const line = pts => pts.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
  // Original routes of each area, drawn faintly behind a route for orientation.
  const areaContext = new Map();
  for (const r of data.routes) if (r.origin === 'original') { if (!areaContext.has(r.mapId)) areaContext.set(r.mapId, []); areaContext.get(r.mapId).push(r); }
  // Green (start) → cyan → orange (finish): the order stays readable where a route crosses itself.
  const STOPS = [[104,217,163],[100,216,223],[255,185,121]];
  function colorAt(t) { const x = Math.max(0, Math.min(1, t)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i; return `rgb(${STOPS[i].map((c,k) => Math.round(c + (STOPS[i+1][k] - c) * f)).join(',')})`; }
  /** Routes in the same area with the same start and finish roads get「经 …」: the roads that tell them apart. */
  function viaText(route) {
    const twins = data.routes.filter(r => r !== route && r.mapId === route.mapId && r.startName === route.startName && r.endName === route.endName);
    if (!twins.length) return '';
    const own = route.roadNames.slice(1, -1), pick = own.filter(n => twins.some(t => !t.roadNames.includes(n)));
    const show = (pick.length ? pick : own).slice(0, 2);
    return show.length ? `经 ${show.join('、')}` : '';
  }
  /**
   * card: the whole area is framed (so the position inside the area shows) with its original routes in grey.
   * detail: the route itself is framed; road numbers at each road start (where known), start / finish callouts.
   */
  function drawing(route, detail = false) {
    const W = detail ? 640 : 320, H = detail ? 340 : 214, pad = detail ? 50 : 16;
    const others = (areaContext.get(route.mapId) || []).filter(r => r !== route).map(r => r.points);
    const frame = detail ? route.points : [route.points, ...others].flat();
    const xs = frame.map(p => p[0]), ys = frame.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const scale = Math.min((W - 2*pad) / ((maxX - minX) || 1), (H - 2*pad) / ((maxY - minY) || 1));
    const left = (W - (maxX - minX) * scale) / 2, top = (H - (maxY - minY) * scale) / 2;
    // Native X/-Z coordinates must be vertically flipped for SVG's downward y axis (north up).
    const project = points => points.map(([x,y]) => [left + (x - minX) * scale, top + (maxY - y) * scale]);
    const pts = project(route.points);
    const image = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'drawing', role: 'img', 'aria-label': `${route.name}：颜色由绿变橙表示先后，绿色起点，橙色终点`, focusable: 'false' });
    image.append(svg('title', {}, route.name));
    const clip = `clip-${++clipCount}`;
    const defs = svg('defs'), clipPath = svg('clipPath', { id: clip }); clipPath.append(svg('rect', { width: W, height: H })); defs.append(clipPath); image.append(defs);
    const context = svg('g', { 'clip-path': `url(#${clip})` });
    for (const o of others) context.append(svg('polyline', { points: line(project(o)), class: 'road-context' }));
    image.append(context);
    const segments = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const [x,y] = pts[i-1], dx = pts[i][0]-x, dy = pts[i][1]-y, len = Math.hypot(dx,dy); segments.push({ x, y, dx: len ? dx/len : 0, dy: len ? dy/len : 0, len, begin: total }); total += len; }
    const pointAt = fraction => { const d = total * fraction, s = segments.find(s => d <= s.begin + s.len) || segments[segments.length-1], t = Math.min(s.len, Math.max(0, d - s.begin)); return { x: s.x + t*s.dx, y: s.y + t*s.dy, dx: s.dx, dy: s.dy }; };
    image.append(svg('polyline', { points: line(pts), class: 'road-shadow' }));
    const pieces = detail ? 60 : 24;
    for (let k = 0; k < pieces; k++) {
      const a0 = total*k/pieces, a1 = total*(k+1)/pieces, part = [];
      for (let i = 1; i < pts.length - 1; i++) { const d = segments[i-1].begin + segments[i-1].len; if (d > a0 && d < a1) part.push(pts[i]); }
      const p0 = pointAt(a0/total), p1 = pointAt(a1/total);
      image.append(svg('polyline', { points: line([[p0.x,p0.y], ...part, [p1.x,p1.y]]), class: 'road-grad', stroke: colorAt((k + .5) / pieces) }));
    }
    const size = detail ? 7 : 6;
    for (const fraction of detail ? [.12,.3,.5,.7,.88] : [.18,.48,.78]) {
      const { x, y, dx, dy } = pointAt(fraction), tx = x - dx*size, ty = y - dy*size, k = size * .58;
      image.append(svg('polyline', { points: `${f1(tx-dy*k)},${f1(ty+dx*k)} ${f1(x)},${f1(y)} ${f1(tx+dy*k)},${f1(ty-dx*k)}`, class: 'road-arrow' }));
    }
    const first = pts[0], last = pts[pts.length-1], near = Math.hypot(first[0]-last[0], first[1]-last[1]) < 18;
    if (detail && Array.isArray(route.roadStarts)) {
      // Numbers try both sides of the road and step outwards until they clear the markers, the line and each other.
      const placed = [[first[0], first[1], 14], [last[0], last[1], 14]];
      const clear = (bx, by) => { for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i][0]-bx, pts[i][1]-by) < 11) return false; return true; };
      route.roadStarts.forEach((fraction, i) => {
        if (i === 0) return;
        const { x, y, dx, dy } = pointAt(fraction);
        let best = null;
        for (const dist of [17, 27, 38, 50, 64]) for (const side of [1, -1]) {
          if (best) break;
          const bx = x - dy*dist*side, by = y + dx*dist*side;
          if (bx < 12 || bx > W-12 || by < 12 || by > H-12) continue;
          if (placed.every(([px,py,pr]) => Math.hypot(px-bx, py-by) > pr + 11) && clear(bx, by)) best = [bx, by];
        }
        if (!best) best = [x - dy*17, y + dx*17];
        placed.push([best[0], best[1], 10]);
        image.append(svg('line', { x1: f1(x), y1: f1(y), x2: f1(best[0]), y2: f1(best[1]), class: 'road-tick' }),
          svg('circle', { cx: f1(best[0]), cy: f1(best[1]), r: 10, class: 'road-badge' }),
          svg('text', { x: f1(best[0]), y: f1(best[1] + 4.2), 'text-anchor': 'middle', class: 'road-number' }, String(i + 1)));
      });
    }
    image.append(svg('circle', { cx: last[0], cy: last[1], r: near ? 8.5 : 5.5, class: 'road-finish' }), svg('circle', { cx: first[0], cy: first[1], r: 4.5, class: 'road-start' }));
    if (detail) {
      // Callouts in the top or bottom margin strip, linked by a dashed leader line.
      const th = 24, strip = { top: 6, bottom: H - th - 6 };
      const box = (pt, text, edge) => { const tw = Math.min(W/2 - 14, 18 + [...text].length * 13); return { pt, text, edge, tw, bx: Math.max(8, Math.min(W - tw - (edge === 'top' ? 40 : 8), pt[0] - tw/2)), by: strip[edge] }; };
      const s = box(first, `起点路段 · ${route.startName}`, first[1] < H/2 ? 'top' : 'bottom');
      const e = box(last, `终点路段 · ${route.endName}`, last[1] < H/2 ? 'top' : 'bottom');
      if (s.edge === e.edge && s.bx < e.bx + e.tw + 8 && e.bx < s.bx + s.tw + 8) {
        const [l, r] = s.pt[0] <= e.pt[0] ? [s, e] : [e, s];
        l.bx = Math.max(8, Math.min(l.bx, W - l.tw - r.tw - (l.edge === 'top' ? 50 : 18))); r.bx = Math.min(W - r.tw - (r.edge === 'top' ? 40 : 8), Math.max(r.bx, l.bx + l.tw + 10));
      }
      for (const [b, cls] of [[s, 'start'], [e, 'finish']]) {
        const ex = Math.max(b.bx + 8, Math.min(b.bx + b.tw - 8, b.pt[0])), ey = b.edge === 'top' ? b.by + th : b.by;
        image.append(svg('line', { x1: f1(b.pt[0]), y1: f1(b.pt[1]), x2: f1(ex), y2: f1(ey), class: `callout-lead ${cls}` }),
          svg('rect', { x: f1(b.bx), y: f1(b.by), width: f1(b.tw), height: th, rx: 6, class: `callout ${cls}` }),
          svg('text', { x: f1(b.bx + b.tw/2), y: f1(b.by + 16.5), 'text-anchor': 'middle', class: `callout-text ${cls}` }, b.text));
      }
    } else {
      image.append(svg('text', { x: first[0]-(near?11:0), y: first[1]-12, 'text-anchor': near?'end':'middle', class: 'point-label start-label' }, '起'), svg('text', { x: last[0]+(near?11:0), y: last[1]+18, 'text-anchor': near?'start':'middle', class: 'point-label finish-label' }, '终'));
    }
    const north = svg('g', { transform: `translate(${W - (detail ? 22 : 14)},${detail ? 22 : 15})`, class: 'north' });
    north.append(svg('path', { d: detail ? 'M0,-12 L6,4 L0,0 L-6,4 Z' : 'M0,-8 L4,3 L0,0 L-4,3 Z' }), svg('text', { y: detail ? 16 : 12, 'text-anchor': 'middle' }, '北'));
    image.append(north);
    return image;
  }
  function setMap(value) { state.map=value;state.page=1;$('mobile-map').value=value;render(); }
  for (const map of [{id:'all',name:'全部区域'},...data.maps]) {
    const count=map.id==='all'?data.routes.length:data.routes.filter(r=>r.mapId===map.id).length;
    const button=element('button',null,'map-button');button.type='button';button.dataset.map=String(map.id);button.append(element('span',map.name),element('span',count,'map-count'));button.addEventListener('click',()=>setMap(String(map.id)));$('map-list').append(button);
    const option=element('option',`${map.name} · ${count} 条`);option.value=String(map.id);$('mobile-map').append(option);
  }
  function filtered() { const query=state.query.trim().toLocaleLowerCase();return data.routes.filter(r=>(state.map==='all'||r.mapId===Number(state.map))&&(state.origin==='all'||r.origin===state.origin)&&(!query||[r.name,r.startName,r.endName,String(r.id),maps.get(r.mapId),...r.roadNames].some(v=>v.toLocaleLowerCase().includes(query)))); }
  function openRoute(route,button) {
    state.selected=route.id;
    document.querySelectorAll('.route-card').forEach(card=>{const selected=Number(card.dataset.id)===route.id;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));});
    previousFocus=button;
    $('dialog-category').className=`badge ${route.origin}`;$('dialog-category').textContent=originNames[route.origin];
    const via=viaText(route);
    $('dialog-title').textContent=`${maps.get(route.mapId)} · ${route.name}${via?`（${via}）`:''}`;
    $('dialog-map').replaceChildren(drawing(route,true));$('dialog-start').textContent=route.startName;$('dialog-end').textContent=route.endName;
    const list=element('ol',null,'road-list');
    route.roadNames.forEach((name,i)=>{const item=element('li');item.style.setProperty('--road-color',colorAt(Array.isArray(route.roadStarts)?route.roadStarts[i]:i/Math.max(1,route.roadNames.length-1)));item.append(element('b',CIRCLED[i]||`(${i+1})`),element('span',name));list.append(item);});
    $('dialog-roads').replaceChildren(list);
    const note=route.origin==='newStart137'?'实验新起点路线：发车、终点与实际游玩仍需实机验收。':'';
    $('dialog-note').textContent=note;$('dialog-note').hidden=!note;
    $('route-dialog').showModal();document.body.classList.add('modal-open');$('close-dialog').focus();
  }
  function card(route) {
    const button=element('button',null,'route-card');button.type='button';button.dataset.id=String(route.id);button.classList.toggle('selected',state.selected===route.id);button.setAttribute('aria-pressed',String(state.selected===route.id));button.setAttribute('aria-label',`查看 ${maps.get(route.mapId)} ${route.name}`);
    const heading=element('div',null,'card-heading');heading.append(element('span',originNames[route.origin],`badge ${route.origin}`),element('span',`NO.${String(route.id).padStart(3,'0')}`,'route-id'));
    const body=element('div',null,'card-body');body.append(element('div',maps.get(route.mapId),'card-location'),element('h3',route.name));
    const endpoints=element('div',null,'card-endpoints');endpoints.append(element('i',null,'dot start'),element('span',route.startName),element('i',null,'dot finish'),element('span',route.endName));body.append(endpoints);
    const via=viaText(route);if(via)body.append(element('div',via,'card-via'));
    button.append(heading,drawing(route),body);button.addEventListener('click',()=>openRoute(route,button));return button;
  }
  function render() {
    const routes=filtered(),pages=Math.max(1,Math.ceil(routes.length/state.size));state.page=Math.min(state.page,pages);
    $('map-title').textContent=state.map==='all'?'全部区域':maps.get(Number(state.map));$('route-count').textContent=`${routes.length} 条路线`;
    document.querySelectorAll('[data-map]').forEach(b=>{const active=b.dataset.map===state.map;b.classList.toggle('active',active);b.setAttribute('aria-current',active?'true':'false');});
    document.querySelectorAll('[data-origin]').forEach(b=>{const active=b.dataset.origin===state.origin;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    $('route-grid').replaceChildren(...routes.slice((state.page-1)*state.size,state.page*state.size).map(card));$('empty-state').hidden=routes.length>0;
    $('page-state').textContent=`${state.page} / ${pages}`;$('previous').disabled=state.page<=1;$('next').disabled=state.page>=pages;
  }
  $('mobile-map').addEventListener('change',e=>setMap(e.target.value));
  document.querySelectorAll('[data-origin]').forEach(b=>b.addEventListener('click',()=>{state.origin=b.dataset.origin;state.page=1;render();}));
  $('search').addEventListener('input',e=>{state.query=e.target.value;state.page=1;render();});
  $('page-size').addEventListener('change',e=>{state.size=Number(e.target.value);state.page=1;render();});
  $('previous').addEventListener('click',()=>{state.page--;render();});$('next').addEventListener('click',()=>{state.page++;render();});
  $('close-dialog').addEventListener('click',()=>$('route-dialog').close());
  $('route-dialog').addEventListener('close',()=>{document.body.classList.remove('modal-open');if(previousFocus?.isConnected)previousFocus.focus();});
  $('route-dialog').addEventListener('click',event=>{if(event.target!==$('route-dialog'))return;const r=$('route-dialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('route-dialog').close();});
  render();
})();
