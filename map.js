(async () => {
    'use strict';
    const root = document.getElementById('winter-network');
    const revision = '20261211-4';
    if (!root.querySelector('[data-priority-key]')) {
      const currentPage = new URL(window.location.href);
      if (currentPage.searchParams.get('v') === revision) {
        throw new Error('В браузере осталась предыдущая версия страницы.');
      }
      currentPage.searchParams.set('v', revision);
      window.location.replace(currentPage.href);
      return;
    }
    const asset = path => path + '?v=' + revision;
    async function readAsset(path) {
      const response=await fetch(asset(path),{cache:'no-cache'});
      if (!response.ok) throw new Error('Не удалось загрузить '+path);
      return response.json();
    }
    const [{createRouteEditor}, {fleet, isDomesticRoute, projectRange}, data, project, geography] = await Promise.all([
      import(asset('./editor.js')),
      import(asset('./flight-range.js')),
      readAsset('./data/network.json'),
      readAsset('./data/project-routes.json'),
      readAsset('./data/geography.json')
    ]);
    const {routes: factualRoutes, points: referencePoints, sources, regionInfo, yCities, yStops,
      launchPriorities = {}} = data;
    const priorityOrder = new Map(Object.keys(launchPriorities).map((id,index)=>[id,index]));
    const isPriority = route=>priorityOrder.has(route.id);
    const openPriority = new URLSearchParams(window.location.search).get('view')==='priority';
    let routes;
    let points;
    const geographyFeatures = geography.arctic.features;
    const regionById = Object.fromEntries(geographyFeatures.map(feature => [feature.properties.id, feature]));
    const zones={
      west:{name:'Западная',regions:['mur','kar','arh','nen','komi']},
      central:{name:'Центральная',regions:['yamal','khmao','kras']},
      east:{name:'Восточная',regions:['yak','chuk']}
    };
    const zoneByRegion=Object.fromEntries(Object.entries(zones).flatMap(([zone,group])=>group.regions.map(id=>[id,zone])));
    const normalizeZone=value=>Object.hasOwn(zones,value)?value:'all';
    const baseNames = ['Талаги', 'Васьково', 'Нарьян-Мар', 'Мурманск', 'Хибины', 'Умба', 'Ловозеро', 'Усинск', 'Петрозаводск'];
    const regionName = 'Мурманская область';
    const overviewExtents = ['network','arctic','yanao','westProject'];
    const wpLabels = {wpBase:'Действующие маршруты',wpDev:'Развитие сети',wpPartner:'Партнёрские линии',wpContract:'Контрактные направления',wpGround:'Наземная стыковка'};
    const wpKinds = Object.keys(wpLabels);
    const wpLayers = {all:wpKinds,priority:wpKinds,base:['wpBase'],development:['wpDev'],partners:['wpPartner'],contracts:['wpContract'],ground:['wpGround']};
    const wpHubs = {'Архангельск':['Талаги','Васьково'],'Мурманск':['Мурманск'],'Петрозаводск':['Петрозаводск'],'Нарьян-Мар':['Нарьян-Мар']};
    const normalizeWpHub = value => Object.hasOwn(wpHubs,value) ? value : 'all';
    const normalizeWpLayer = value => Object.hasOwn(wpLayers,value) ? value : 'all';
    const wpHubInput = root.querySelector('[data-wp-hub]');
    const wpLayerInput = root.querySelector('[data-wp-layer]');
    const wpDestinationInput = root.querySelector('[data-wp-destination]');
    const wpAircraftInput = root.querySelector('[data-wp-aircraft]');
    const projectDestinations = new Set(Array.from(wpDestinationInput.options, option=>option.value));
    const normalizeWpDestination = value => projectDestinations.has(value) ? value : 'outside';
    const projectHubs = new Set(Object.values(wpHubs).flat());
    const normalizeWpAircraft = value => Object.hasOwn(fleet,value) ? value : 'all';
    const kmDisplay = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
    const roundedKm = km => kmDisplay.format(km)+' км';
    const yKinds = ['yaLocal','yaInter','yaPlan','yaCharter'];
    const yLayers = {all:['yaLocal','yaInter'], local:['yaLocal'], regional:['yaInter'], charter:['yaCharter'], yaPlan:['yaPlan']};
    const normalizedYCity = value => yCities.includes(value) || yStops.includes(value) ? value : 'all';
    const baseFilters = [...baseNames,regionName,'Карелия'];
    const murmanskBases = ['Мурманск','Хибины','Умба','Ловозеро'];
    const phaseLabels = {'26':'Окт.–дек. 2026','27':'Янв.–март 2027',both:'Зима 2026/27'};
    const typeLabels = {...wpLabels,regional:'Межрегиональный',vaskovo:'Местный из Васьково',local:'Местная сеть НАО',komi:'Местная сеть Коми',kola:'Местная сеть Мурманской области',karAir:'Рейсы Петрозаводска',karDates:'Карелия · отдельные даты',karAccess:'Наземные связи Карелии',karSeason:'Карелия · навигация и планы',yaLocal:'Внутри ЯНАО',yaInter:'За пределы ЯНАО',yaPlan:'Планы и лето 2027',yaCharter:'Вахтовые и датированные',charter:'Чартер',observed:'Вылеты в истории рейса'};
    const periodInput = root.querySelector('[data-period]');
    const routeInput = root.querySelector('[data-route]');
    const layerInput = root.querySelector('[data-layer]');
    const layerValues = ['connect','inside','regional','local','charter','karAccess','karSeason','yaPlan'];
    const sharedLayerLabels = new Map(Array.from(layerInput.options, option=>[option.value, option.textContent]));
    const yLayerLabels = {all:'Местные и межрегиональные',local:'Только местные',regional:'Только межрегиональные',charter:'Вахтовые и датированные',yaPlan:'Планы и лето 2027'};
    const yCityInput = root.querySelector('[data-yanao-city]');
    yCityInput.add(new Option('Весь ЯНАО','all'));
    for (const [label, items] of [['Города', yCities], ['Другие аэропорты и площадки', yStops]]) {
      const group = document.createElement('optgroup');
      group.label = label;
      for (const item of items) group.append(new Option(item,item));
      yCityInput.append(group);
    }
    const detail = root.querySelector('[data-detail]');
    const routeToggle = root.querySelector('[data-toggle-routes]');
    const fullButton = root.querySelector('[data-fullscreen]');
    const publishedToggle = root.querySelector('[data-toggle-published]');
    const regionLegend = root.querySelector('[data-regions]');
    const zoneControls = root.querySelector('[data-zones]');
    const airportControls = root.querySelector('[data-airport-filters]');
    const lineLegend = root.querySelector('.winter-legend');
    const svg = d3.select(root.querySelector('[data-map]'));
    const chart = root.querySelector('.winter-chart');
    const mapStateKey='arctic-network-planner-map-v1';
    let saved;
    try { saved=JSON.parse(localStorage.getItem(mapStateKey)); } catch {}
    const editor=createRouteEditor(root,referencePoints,project);
    let showPublished = openPriority && editor.hasDraft;
    applyProject(showPublished ? editor.published : editor.workspace);
    function applyProject(workspace) {
      points=Object.assign(Object.create(null),referencePoints,workspace.customPoints);
      routes=[...factualRoutes,...workspace.routes].filter(route=>isDomesticRoute(route,points));
    }
    let base = baseFilters.includes(saved?.base) ? saved.base : 'all';
    let phase = ['26','27'].includes(saved?.phase) ? saved.phase : 'all';
    let layer = layerValues.includes(saved?.layer) ? saved.layer : 'all';
    let selection = !openPriority && routes.some(route => route.id === saved?.route) ? saved.route : '';
    let pointSelection = !openPriority && points[saved?.point] ? saved.point : '';
    let extent = !openPriority && (overviewExtents.includes(saved?.extent) || regionById[saved?.extent]) ? saved.extent : 'westProject';
    let yCity = normalizedYCity(saved?.yCity);
    let wpHub = openPriority ? 'all' : normalizeWpHub(saved?.wpHub);
    let wpLayer = openPriority ? 'priority' : normalizeWpLayer(saved?.wpLayer);
    let wpDestination = openPriority ? 'outside' : normalizeWpDestination(saved?.wpDestination);
    let wpAircraft = openPriority ? 'all' : normalizeWpAircraft(saved?.wpAircraft);
    let regionSelection = !openPriority && regionById[saved?.region] ? saved.region : '';
    let zone = normalizeZone(saved?.zone);
    let routesHidden = !openPriority && saved?.routesHidden === true;
    let visible = [];
    let width = 0;
    let height = 0;
    let projection;
    let transform = d3.zoomIdentity;
    const art = svg.append('g');
    const waterLayer = art.append('g').attr('class','winter-water');
    const gridLayer = art.append('g');
    const lineLayer = art.append('g').attr('class','winter-route-overlay');
    const regionLabels = svg.append('g').attr('aria-hidden','true');
    const geographyLabels = svg.append('g').attr('aria-hidden','true');
    const nodeLayer = svg.append('g').attr('class','winter-route-overlay').attr('aria-hidden','true');
    const zoom = d3.zoom().scaleExtent([0.85, 24]).clickDistance(5)
      .on('zoom', event => {
        transform = event.transform;
        art.attr('transform', transform);
        drawPoints();
      });
    svg.call(zoom).on('dblclick.zoom', null);

    function node(tag, value, parent, cls) {
      const item = document.createElement(tag);
      if (value) item.textContent = value;
      if (cls) item.className = cls;
      parent.append(item);
      return item;
    }

    function links(ids, parent) {
      const knownIds=[...new Set(ids)].filter(id=>id && Object.hasOwn(sources,id));
      if (!knownIds.length) return;
      const row = node('div', '', parent, 'winter-links text-small');
      knownIds.forEach(id => {
        const [label, url] = sources[id];
        const anchor = node('a', label, row);
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      });
    }

    function save() {
      try {
        localStorage.setItem(mapStateKey,JSON.stringify({base, phase, layer, extent, zone, region:regionSelection, route:selection, point:pointSelection, routesHidden, yCity, wpHub, wpLayer, wpDestination, wpAircraft}));
      } catch {}
    }

    function routeTitle(route, compact=false) {
      if (route.dashed && route.flight.endsWith('1084*')) return 'Нарьян-Мар → населённые пункты по загрузке';
      const names = route.names;
      const hasReturn = names.length > 2 && names[0] === names.at(-1);
      return (compact && hasReturn ? names.slice(0,-1) : names).join(' → ');
    }

    function routeOption(route) {
      return [route.flight, routeTitle(route, true), ['vaskovo','kola'].includes(route.kind) && phase === 'all' ? phaseLabels[route.phase] : ''].filter(Boolean).join(' · ');
    }

    function visibleNames() {
      if (extent!=='westProject' && ['connect','inside'].includes(layer))
        return [...new Set(visible.flatMap(route=>route.segments.filter(segment=>segmentScope(segment)===layer).flat()))];
      return [...new Set(visible.flatMap(route => route.names))];
    }

    function connectsToRussia(route) {
      const inProjectArea = name=>points[name].arctic || projectHubs.has(name);
      return route.kind!=='wpGround' && route.names.some(inProjectArea) &&
        route.names.some(name=>!inProjectArea(name));
    }

    function matchesProjectDestination(route) {
      if (wpDestination==='all') return true;
      if (wpDestination==='outside') return connectsToRussia(route);
      return route.names.slice(1).some(name=>points[name].market===wpDestination);
    }

    function activeZone() {
      return extent==='network'?'all':extent==='yanao'?'central':extent==='westProject'?'west':zone;
    }

    function syncFilters(resetView) {
      const regular = ['regional','vaskovo','local','kola','komi','karAir','karDates'];
      const layers = {all:regular,connect:regular,inside:regular,regional:['regional','karAir'],local:['vaskovo','local','kola','komi','karDates'],
        charter:['charter'],karAccess:['karAccess'],karSeason:['karSeason']};
      const isYanao=extent==='yanao';
      const isProject=extent==='westProject';
      publishedToggle.hidden=!isProject || !editor.hasDraft;
      publishedToggle.textContent=showPublished?'Показать черновик':'Показать общую версию';
      const selectedBases = base===regionName ? murmanskBases : [base];
      const selectedZone=activeZone();
      if (!isProject && (isYanao ? !yLayers[layer] : layer==='yaPlan')) layer='all';
      const activeLayer = isYanao ? yLayers[layer] : layers[layer];
      const showYanaoInOverview=extent==='arctic' && ['central','all'].includes(selectedZone) && base==='all';
      visible = routes.filter(route => {
        if (isProject) return wpLayers[wpLayer].includes(route.kind) &&
          (wpLayer!=='priority' || isPriority(route)) &&
          (wpHub==='all' || wpHubs[wpHub].some(name=>route.names.includes(name))) &&
          matchesProjectDestination(route) &&
          (wpAircraft==='all' || projectRange(route,points)?.eligible.includes(wpAircraft));
        if (wpKinds.includes(route.kind)) return false;
        if (route.phase!=='seasonal' && phase!=='all' && route.phase!=='both' && route.phase!==phase) return false;
        if (isYanao) return activeLayer.includes(route.kind) && (yCity==='all' || route.names.includes(yCity));
        if (yKinds.includes(route.kind)) return showYanaoInOverview && route.kind!=='yaPlan' &&
          (yLayers[layer]?.includes(route.kind) || ['inside','connect'].includes(layer) &&
            ['yaLocal','yaInter'].includes(route.kind) && route.segments.some(segment=>segmentScope(segment)===layer));
        return activeLayer.includes(route.kind) &&
          (selectedZone==='all' || route.area==='kar' && selectedZone==='west' ||
            route.names.some(name=>zoneByRegion[points[name].arctic]===selectedZone)) &&
          (!['connect','inside'].includes(layer) || route.segments.some(segment=>segmentScope(segment)===layer)) &&
          (base==='all' || selectedBases.some(hub=>route.base===hub ||
            ['regional','karAir','karSeason'].includes(route.kind) && route.names.includes(hub)));
      });
      if (isProject && wpLayer==='priority') visible.sort((a,b)=>priorityOrder.get(a.id)-priorityOrder.get(b.id));
      if (!visible.some(route => route.id === selection)) selection = '';
      if (!visibleNames().includes(pointSelection)) pointSelection = '';
      root.querySelectorAll('[data-base]').forEach(button => button.setAttribute('aria-pressed', button.dataset.base === base));
      root.querySelectorAll('[data-extent]').forEach(button => button.setAttribute('aria-pressed',
        button.dataset.extent===(overviewExtents.includes(extent)?extent:'arctic')));
      zoneControls.hidden=extent==='network' || isYanao || isProject;
      airportControls.hidden=isYanao || isProject || !['west','all'].includes(selectedZone);
      root.querySelector('[data-view-title]').textContent=isProject
        ? 'Проект маршрутной сети · Западное плечо'
        : 'Арктическая зона России · авиасеть 2026/27';
      root.querySelector('[data-view-dates]').textContent=isProject
        ? (wpLayer==='priority' ? 'Первая очередь по России · 2027' : 'Российская маршрутная сеть · 2027') + (editor.hasDraft ? showPublished ? ' · общая версия' : ' · локальный черновик' : '')
        : '25 октября 2026 — 27 марта 2027 · сверено 11 декабря 2026';
      root.querySelector('.winter-pickers').classList.toggle('project-pickers',isProject);
      root.querySelectorAll('[data-project-control]').forEach(label=>{ label.hidden=!isProject; });
      root.querySelectorAll('[data-schedule-control]').forEach(label=>{ label.hidden=isProject; });
      wpHubInput.value=wpHub;
      wpLayerInput.value=wpLayer;
      wpDestinationInput.value=wpDestination;
      wpAircraftInput.value=wpAircraft;
      root.querySelector('[data-yanao-cities]').hidden=!isYanao;
      yCityInput.value=yCity;
      for (const option of layerInput.options) {
        option.hidden=isYanao ? !yLayers[option.value] : option.value==='yaPlan';
        option.textContent=(isYanao ? yLayerLabels[option.value] : sharedLayerLabels.get(option.value)) || sharedLayerLabels.get(option.value);
      }
      updateRouteVisibility();
      const shownKinds=new Set(visible.map(route=>route.kind));
      lineLegend.querySelector('[data-priority-key]').hidden=!isProject || !visible.some(isPriority);
      const ordinaryKinds=new Set(visible.filter(route=>!isPriority(route)).map(route=>route.kind));
      lineLegend.querySelectorAll('[data-project-key]').forEach(key=>{ key.hidden=!ordinaryKinds.has(key.dataset.projectKey); });
      lineLegend.querySelectorAll('[data-air-key]').forEach(key=>{ key.hidden=isProject || isYanao || base==='Карелия' || !visible.some(route=>!yKinds.includes(route.kind)); });
      lineLegend.querySelectorAll('[data-yanao-key]').forEach(key=>{ key.hidden=!shownKinds.has(key.dataset.yanaoKey); });
      lineLegend.querySelector('[data-dated-key]').hidden=isProject || (isYanao ? !visible.some(route=>route.dashed && ['yaLocal','yaInter'].includes(route.kind)) : base==='Карелия' && !shownKinds.has('karDates'));
      root.querySelector('[data-kar-air-key]').hidden=!visible.some(route=>route.kind==='karAir'||route.kind==='karDates');
      root.querySelector('[data-kar-access-key]').hidden=isProject || layer!=='karAccess';
      root.querySelector('[data-kar-season-key]').hidden=isProject || layer!=='karSeason';
      periodInput.disabled=['karSeason','yaPlan'].includes(layer);
      zoneControls.querySelectorAll('[data-zone]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.zone===selectedZone));
      regionLegend.querySelectorAll('[data-zone-legend]').forEach(group=>{
        group.hidden=selectedZone!=='all' && group.dataset.zoneLegend!==selectedZone;
      });
      periodInput.value = phase;
      layerInput.value = layer;
      routeInput.replaceChildren(new Option('Все маршруты', ''));
      for (const kind of Object.keys(typeLabels)) {
        const matching = visible.filter(route => route.kind === kind);
        if (!matching.length) continue;
        const group = node('optgroup','',routeInput);
        group.label = wpLabels[kind] || {'regional':'Межрегиональные','vaskovo':'Васьково','local':'НАО','komi':'Коми · местные','karAir':'Карелия · регулярные','karDates':'Карелия · отдельные даты','karAccess':'Карелия · автобусы и поезд','karSeason':'Карелия · навигация и планы','yaLocal':'Внутри ЯНАО','yaInter':'За пределы ЯНАО','yaPlan':'Планы и лето 2027','yaCharter':'Вахтовые и датированные','kola':'Мурманская область · местные','charter':'Чартеры','observed':'История'}[kind];
        matching.forEach(route => group.append(new Option(routeOption(route),route.id)));
      }
      routeInput.value = selection;
      if (resetView && width) drawMap();
      else refresh();
    }

    function segmentScope([a,b]) {
      const origin=points[a], destination=points[b];
      if (origin.foreign || destination.foreign) return 'foreign';
      if (origin.arctic && destination.arctic) return 'inside';
      return origin.arctic!==destination.arctic ? 'connect' : 'outside';
    }

    function drawMap() {
      const activeNames = visibleNames();
      const projectAnchors=wpHub==='all'?Object.values(wpHubs).flat():wpHubs[wpHub];
      const names = extent==='westProject' && activeNames.length<2 ? [...new Set([...projectAnchors,'Талаги','Петрозаводск','Мурманск','Нарьян-Мар'])]
        : extent==='yanao' && yCity!=='all' ? [...new Set([yCity,...activeNames])]
        : activeNames.length > 1 || extent!=='network' || base==='Карелия' ? activeNames : baseNames;
      const features = {type:'FeatureCollection',features:[]};
      if (names.length) features.features.push({type:'Feature',geometry:{type:'MultiPoint',coordinates:names.map(name => points[name].pos)}});
      const selectedZone=activeZone();
      if (extent==='yanao') {
        if (yCity==='all' || activeNames.length<2) features.features.push(regionById.yamal);
      } else if (extent==='arctic') {
        features.features.push(...geographyFeatures.filter(feature=>selectedZone==='all'||zoneByRegion[feature.properties.id]===selectedZone));
      } else if (regionById[extent]) {
        features.features.splice(0,features.features.length,regionById[extent]);
      } else if (base===regionName && (layer==='local' || !activeNames.length)) {
        const mur=regionById.mur;
        const coastalArea=mur.geometry.coordinates.filter(polygon=>polygon[0].some(point=>point[1]<72));
        features.features.push({type:'Feature',geometry:{type:'MultiPolygon',coordinates:coastalArea}});
      }
      if (base==='Карелия') features.features.push(geography.karelia);
      const broadView=extent==='yanao' || extent==='arctic' && selectedZone!=='west' || regionById[extent]&&!regionInfo[extent].west;
      const polarRotation=selectedZone==='central'?[-80,-72]:selectedZone==='east'?[-164,-73]:[-105,-90];
      const projector=broadView
        ? d3.geoAzimuthalEquidistant().rotate(polarRotation)
        : d3.geoConicConformal().parallels([55,70]).rotate([-43,0]).center([0,61]);
      const margin=width<450?18:42;
      projection=projector.fitExtent([[margin,37],[width-margin,height-45]],features)
        .clipExtent([[-2*width,-2*height],[3*width,3*height]]);
      const path=d3.geoPath(projection).digits(2);
      waterLayer.selectAll('.winter-land').data([broadView?geography.overviewLand:geography.land]).join('path').attr('class','winter-land').attr('d',path);
      waterLayer.selectAll('.winter-region').data(geographyFeatures,feature=>feature.properties.id).join('path')
        .attr('class','winter-region cursor-interaction').attr('data-region-path',feature=>feature.properties.id)
        .attr('data-region-zone',feature=>zoneByRegion[feature.properties.id])
        .classed('is-zone-muted',feature=>extent==='yanao' ? feature.properties.id!=='yamal' : selectedZone!=='all' && zoneByRegion[feature.properties.id]!==selectedZone)
        .style('--region-color',feature=>'var(--area-'+feature.properties.id+')')
        .attr('data-tooltip',feature=>regionInfo[feature.properties.id].name)
        .attr('d',path).on('click',(event,feature)=>{
          event.stopPropagation();
          selectRegion(feature.properties.id,false);
        });
      waterLayer.selectAll('.winter-karelia').data(base==='Карелия'||extent==='westProject'?[geography.karelia]:[]).join('path')
        .attr('class','winter-karelia').attr('d',path);
      waterLayer.selectAll('.winter-lakes').data([geography.lakes]).join('path').attr('class','winter-lakes').attr('d',path);
      waterLayer.selectAll('.winter-rivers').data([geography.rivers]).join('path').attr('class','winter-rivers').attr('d',path);
      gridLayer.selectAll('path').data([d3.geoGraticule().step([10,5])()]).join('path').attr('class','winter-graticule').attr('d',path);
      svg.call(zoom.transform, d3.zoomIdentity);
      refresh();
    }

    function edgeData() {
      const index = new Map();
      for (const route of visible) for (const segment of route.segments) {
        const scope=segmentScope(segment);
        if (extent!=='westProject' && ['connect','inside'].includes(layer) && layer!==scope) continue;
        const key = [route.kind, ...[...segment].sort()].join('|');
        if (!index.has(key)) index.set(key,{segment,scope,kind:route.kind,routes:[]});
        index.get(key).routes.push(route);
      }
      return [...index.values()];
    }

    function refresh() {
      if (projection) {
        const path = d3.geoPath(projection).digits(2);
        const edgeOrder = edge=>edge.routes.some(r=>r.id===selection) ? 2 : Number(edge.routes.some(isPriority));
        const edges = edgeData().sort((a,b)=>edgeOrder(a)-edgeOrder(b));
        const groups = lineLayer.selectAll('g').data(edges).join(enter => {
          const g = enter.append('g');
          g.append('path').attr('class','winter-line');
          g.append('path').attr('class','winter-hit cursor-interaction');
          return g;
        }).attr('class', edge => {
          const highlighted = edge.routes.some(r => r.id === selection || (pointSelection && r.names.includes(pointSelection)));
          const state = selection || pointSelection ? highlighted ? ' is-active' : ' is-muted' : '';
          const isDashed = edge.routes.every(r => r.dashed) ||
            edge.segment.includes('Харьягинский') && edge.routes.every(r => r.kind === 'local');
          const scopeClass=wpKinds.includes(edge.kind)||yKinds.includes(edge.kind)||['karAccess','karSeason'].includes(edge.kind) ? '' : ' '+edge.scope;
          const priorityClass=edge.routes.some(isPriority) ? ' is-priority' : '';
          return edge.kind + scopeClass + state + priorityClass + (isDashed ? ' is-dashed' : '');
        });
        groups.selectAll('path').attr('d', function () {
          const edge = this.parentNode.__data__;
          return path({type:'LineString',coordinates:edge.segment.map(name => points[name].pos)});
        });
        groups.select('.winter-hit').on('click', (event, edge) => {
          event.stopPropagation();
          selectRoute((edge.routes.find(route=>route.id===selection) || edge.routes.find(isPriority) || edge.routes[0]).id);
        });
        waterLayer.selectAll('.winter-region').classed('is-region-selected',feature=>feature.properties.id===regionSelection);
        regionLegend.querySelectorAll('[data-region]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.region===regionSelection));
        drawPoints();
      }
      showDetail();
    }

    function drawPoints() {
      if (!projection) return;
      const selectedRoute = visible.find(item => item.id === selection);
      const selectedZone=activeZone();
      const areaLabels=extent==='arctic' || regionById[extent]
        ? Object.entries(regionInfo).filter(([id])=>selectedZone==='all'||zoneByRegion[id]===selectedZone)
          .map(([id,value])=>({id,label:value.short,xy:transform.apply(projection(value.label))}))
          .filter(({xy})=>xy[0]>35&&xy[0]<width-35&&xy[1]>15&&xy[1]<height-15)
        : [];
      const shownAreaLabels=[];
      for (const candidate of areaLabels) {
        if (shownAreaLabels.some(item=>Math.abs(item.xy[0]-candidate.xy[0])<69&&Math.abs(item.xy[1]-candidate.xy[1])<17)) continue;
        shownAreaLabels.push(candidate);
      }
      regionLabels.selectAll('text').data(shownAreaLabels,area=>area.id).join('text').attr('class','winter-area-label text-small')
        .attr('x',area=>area.xy[0]).attr('y',area=>area.xy[1]).attr('text-anchor','middle').text(area=>area.label);
      const priorityPoints = new Set([...baseNames,...yCities]);
      const mapNames = visibleNames();
      if (extent==='yanao' && yCity!=='all' && !mapNames.includes(yCity)) mapNames.push(yCity);
      const nodes = mapNames.map(name => {
        const [x,y] = transform.apply(projection(points[name].pos));
        const active = name === pointSelection || selectedRoute?.names.includes(name);
        return {name,x,y,active,hub:priorityPoints.has(name),airport:!!points[name].code};
      }).filter(n => n.x > 3 && n.x < width-3 && n.y > 4 && n.y < height-4);
      const group = nodeLayer.selectAll('g').data(nodes, n => n.name).join(enter => {
        const g = enter.append('g').attr('class','cursor-interaction');
        g.append('circle').attr('class','winter-dot');
        g.append('circle').attr('class','winter-target');
        return g;
      }).attr('transform', n => 'translate('+n.x+','+n.y+')')
        .attr('class', n => 'cursor-interaction'+(n.hub?' winter-hub':'')+(n.active?' winter-active-node':''));
      group.select('.winter-dot').attr('r', n => n.hub ? 5.2 : n.active ? 4.7 : n.airport ? 3.5 : 2.5);
      group.select('.winter-target').attr('r', n => n.hub ? 9 : 6)
        .attr('data-tooltip', n => n.name).on('click', (event,n) => {
          event.stopPropagation();
          pointSelection = pointSelection === n.name ? '' : n.name;
          selection = '';
          regionSelection = '';
          routeInput.value = '';
          refresh();
          save();
        });

      const typography = Number.parseFloat(getComputedStyle(root).fontSize) || 14;
      const labelCandidates = nodes.filter(n => n.hub || n.airport || n.active || transform.k > 1.65 || base === 'Васьково' ||
        base==='Карелия' || layer==='karAccess' || layer==='karSeason' || extent==='westProject' && (wpHub!=='all' || wpLayer==='base') || extent==='yanao' && (layer==='local'||yCity!=='all') || base===regionName && layer==='local')
        .sort((a,b) => Number(b.hub)-Number(a.hub) || Number(b.active)-Number(a.active) || Number(b.airport)-Number(a.airport));
      const boxes = [];
      const labels = [];
      for (const n of labelCandidates) {
        const label = n.name.replace('Москва · ','').replace(' (Архангельская обл.)','').replace(' (НАО)','');
        const length = label.length * typography * 0.53;
        const directions = n.name === 'Васьково' ? [-1,1] : [1,-1];
        const offsets = n.hub || n.airport ? [0,-13,13] : [0];
        let placed=false;
        for (const offset of offsets) {
          for (const side of directions) {
            const x = n.x + side*8;
            const y = n.y + offset;
            const left = side===1 ? x : x-length;
            const box = [left,y-9,left+length,y+7];
            if (left<3 || box[2]>width-4 || box[1]<1 || box[3]>height-1 ||
                boxes.some(b => box[0]<b[2]+3 && box[2]>b[0]-3 && box[1]<b[3] && box[3]>b[1])) continue;
            labels.push({name:n.name,label,x,y,side,hub:n.hub});
            boxes.push(box);
            placed=true;
            break;
          }
          if (placed) break;
        }
      }
      nodeLayer.selectAll('text').data(labels,n=>n.name).join('text').attr('class',n=>n.hub?'winter-place winter-hub-label':'winter-place text-small')
        .attr('x',n=>n.x).attr('y',n=>n.y).attr('text-anchor',n=>n.side===1?'start':'end').attr('dy','0.33em').text(n=>n.label);
      const seas = (extent==='arctic'?[]:[['Баренцево море',[42,70.1]],['Белое море',[36.5,65.9]],['Карское море',[64.6,71.1]]])
        .map(([name,coord]) => ({name,xy:transform.apply(projection(coord))}))
        .filter(({xy}) => xy[0]>67 && xy[0]<width-67 && xy[1]>40 && xy[1]<height-26);
      geographyLabels.selectAll('text').data(seas,x=>x.name).join('text').attr('class','winter-sea text-small')
        .attr('x',x=>x.xy[0]).attr('y',x=>x.xy[1]).attr('text-anchor','middle').text(x=>x.name);
    }

    function showDetail() {
      detail.replaceChildren();
      const route = visible.find(r => r.id === selection);
      if (route) {
        const priority = launchPriorities[route.id];
        node('h3', routeTitle(route), detail);
        const isAir=!['karAccess','karSeason','wpGround'].includes(route.kind) && !wpKinds.includes(route.kind);
        const relation=isAir && route.segments.some(segment=>segmentScope(segment)==='connect')?'Связь АЗРФ с сетью России':'';
        const scopeName=wpKinds.includes(route.kind)||yKinds.includes(route.kind)?typeLabels[route.kind]:route.kind==='charter'?'Чартер':route.kind==='karDates'?'Отдельные даты':'';
        node('p',[relation,scopeName,route.flight,route.carrier,route.equip,phaseLabels[route.phase]].filter(Boolean).join(' · '),detail);
        node('p', route.when + (route.time ? ' · вылет '+route.time : ''),detail,'tabular-nums');
        if (wpKinds.includes(route.kind)) {
          const profile=projectRange(route,points);
          if (profile) {
            const market=points[route.names.at(-1)]?.market;
            const label=connectsToRussia(route) ? 'Связь с остальной Россией' : '';
            const distance=profile.legs.length===1 ? 'По прямой '+roundedKm(profile.longestKm)
              : 'Дальность по участкам · '+profile.legs.map(leg=>leg.from+' — '+leg.to+' '+roundedKm(leg.km)).join(' · ');
            node('p',[label,market,distance].filter(Boolean).join(' · '),detail,'tabular-nums');
            const types=profile.eligible.map(type=>fleet[type].name).join(', ');
            node('p',types ? 'В пределах заданной дальности '+types+'.' : 'За пределами дальности всех типов в сценарии.',
              detail,'text-small');
            node('p','Расстояние по прямой. Для рейса проверяются трасса, аэродромы и полезная нагрузка.',detail,'text-small text-muted');
            if (priority) {
              const aircraft=fleet[priority.aircraft];
              node('h4','Первая очередь · '+priority.action,detail);
              node('p',priority.evidence,detail);
              node('p','Для расчёта '+aircraft.name+' · запас по прямой '+roundedKm(aircraft.limit-profile.longestKm),detail,'tabular-nums');
              node('p',priority.check,detail,'text-small');
            }
          }
        }
        if (route.flight.endsWith('1084*')) node('p',route.names.slice(1).join(', '),detail);
        if (route.rows) {
          const list=node('ul','',detail,'winter-times text-small tabular-nums');
          route.rows.forEach(row => node('li',row.point+' — прибытие '+row.arrive+', обратно '+row.backDepart+' → '+row.backArrive,list));
        }
        if (route.detail) node('p',route.detail,detail,'text-small text-muted');
        if (route.arhDepart) {
          const disclosure=node('details','',detail,'winter-arh');
          node('summary','Строки расписания аэропорта Талаги',disclosure);
          for (const [heading,rows] of [['Из Талагов',route.arhDepart],['В Талаги',route.arhArrive]]) {
            node('h3',heading,disclosure);
            const list=node('ul','',disclosure,'winter-times text-small tabular-nums');
            rows.forEach(row=>node('li',row.filter(Boolean).join(' · '),list));
          }
        }
        links(priority ? [...new Set([...priority.refs,...route.refs])] : route.refs,detail);
        return;
      }
      if (pointSelection) {
        const point = points[pointSelection];
        node('h3', [pointSelection,point.code].filter(Boolean).join(' · '),detail);
        if (point.role) node('p',point.role,detail,'text-small text-muted');
        else if (point.town && !['karAccess','karSeason'].includes(layer))
          node('p','На карте показан населённый пункт. Координаты посадочной площадки требуют уточнения.',detail,'text-small text-muted');
        const row = node('div','',detail,'winter-links');
        visible.filter(r=>r.names.includes(pointSelection)).forEach(r => {
          const button = node('button',routeOption(r),row,'btn');
          button.type='button';
          button.addEventListener('click',()=>selectRoute(r.id));
        });
        links([point.source],detail);
        return;
      }
      if (regionSelection) {
        const info=regionInfo[regionSelection];
        node('h3',info.name,detail);
        node('p',info.status,detail);
        if (info.territories) node('p',info.territories,detail,'text-small');
        if (!info.west) node('p','На этом этапе расписание собирается по Северо-Западу.',detail,'text-small text-muted');
        links(['arcticLaw',info.geoSource,info.extraGeo].filter(Boolean),detail);
        return;
      }
      if (extent==='westProject') {
        node('h3',wpLayer==='priority' ? 'Первая очередь' : wpHub==='all' ? 'Проект грузопассажирской сети' : wpHub,detail);
        if (!visible.length) {
          node('p','Для выбранных фильтров в проекте маршрутов нет.',detail);
          return;
        }
        if (wpLayer==='priority') {
          node('p','Сезонные возвраты опираются на историю перевозок. Для новых линий в карточках указано, как проверить спрос перед запуском.',detail,'text-small');
          const actions=node('div','',detail,'winter-links');
          for (const candidate of visible) {
            const button=node('button',routeTitle(candidate,true),actions,'btn');
            button.type='button';
            button.addEventListener('click',()=>selectRoute(candidate.id));
          }
          return;
        }
        const counts = wpKinds.map(kind=>{
          const count=visible.filter(route=>route.kind===kind).length;
          return count ? wpLabels[kind]+' — '+count : '';
        }).filter(Boolean);
        node('p',counts.join(' · '),detail);
        const connections=visible.filter(connectsToRussia).length;
        if (connections) node('p','Связей с остальной Россией — '+connections+'.',detail,'text-small');
        node('p','Фильтр самолёта использует расстояние по прямой на каждом участке.',detail,'text-small text-muted');
        links(['wpTraffic','wpFavt'],detail);
        return;
      }
      const yCount = kind => new Set(visible.filter(route=>route.kind===kind).map(route=>{
        const itinerary=route.names.join('|'), reverse=route.names.slice().reverse().join('|');
        return itinerary<reverse ? itinerary:reverse;
      })).size;
      const ySummary=yKinds.map((kind,index)=>{
        const count=yCount(kind);
        return count ? ['местных','межрегиональных','в планах','вахтовых и датированных'][index]+' — '+count : '';
      }).filter(Boolean);
      if (extent==='yanao') {
        node('h3',yCity==='all'?'Ямало-Ненецкий автономный округ':yCity,detail);
        if (ySummary.length) node('p',ySummary.join(' · '),detail);
        else node('p','Для выбранного пункта и слоя подтверждённых рейсов в проверенном расписании нет.',detail);
        if (yCity==='all' && ['all','local'].includes(layer)) {
          node('p','Показаны уникальные маршруты, включая цепочки с промежуточными посадками.',detail,'text-small');
          node('p','У ряда линий Ми-8 календарь опубликован до конца 2026 года. На 2027 год по ним есть тарифы, даты требуют сверки.',detail,'text-small text-muted');
        }
        if (['Губкинский','Муравленко'].includes(yCity)) {
          node('p','Город входит в зону обслуживания аэропорта Ноябрьск.',detail,'text-small');
          links(yCity==='Муравленко'?['yNoAir','yBusMur']:['yNoAir'],detail);
        } else if (['all','local','regional'].includes(layer)) {
          links(layer==='local'?['yPublicHeli','yPublicSly','yHeliTariff']:layer==='regional'?['yPublicSly','yPublicNux']:
            ['yPublicHeli','yPublicSly','yPublicNux','yHeliTariff'],detail);
        } else links(['yDistrict','yHubs'],detail);
        return;
      }
      const vkCount = new Set(visible.filter(r=>r.kind==='vaskovo').flatMap(r=>r.names).filter(n=>n!=='Васьково')).size;
      const localCount = new Set(visible.filter(r=>r.kind==='local' && r.names[0]==='Нарьян-Мар').flatMap(r=>r.names).filter(n=>n!=='Нарьян-Мар')).size;
      const regionalCount = visible.filter(r=>r.kind==='regional').length;
      const karAirCount = visible.filter(r=>r.kind==='karAir').length;
      const karDateCount = visible.filter(r=>r.kind==='karDates').length;
      const kolaHubs = new Set(visible.filter(r=>r.kind==='kola').map(r=>r.base));
      const kolaCount = new Set(visible.filter(r=>r.kind==='kola').flatMap(r=>r.names).filter(n=>!kolaHubs.has(n))).size;
      const summary = [];
      const connectiveCount=visible.filter(route=>!yKinds.includes(route.kind) && !['karAccess','karSeason'].includes(route.kind) &&
        route.segments.some(segment=>segmentScope(segment)==='connect')).length;
      if (regionalCount) summary.push('межрегиональных линий из АЗРФ — '+regionalCount);
      if (karAirCount) summary.push('регулярных направлений Петрозаводска — '+karAirCount);
      if (karDateCount && base==='Карелия') summary.push('направлений по отдельным датам — '+karDateCount);
      if (layer==='karAccess' && visible.length) summary.push('наземных маршрутов — '+visible.length);
      if (layer==='karSeason' && visible.length) summary.push('сезонных связей и планов — '+visible.length);
      if (connectiveCount && ['all','connect','regional'].includes(layer)) summary.push('связей с сетью России — '+connectiveCount);
      if (vkCount) summary.push('пунктов из Васьково — '+vkCount);
      if (localCount) summary.push('местных пунктов из Нарьян-Мара — '+localCount);
      if (kolaCount) summary.push('местных пунктов в Мурманской области — '+kolaCount);
      if (layer==='charter' && visible.length) summary.push('чартерных линий — '+visible.length);
      if (layer==='observed' && visible.length) summary.push('линий в истории рейсов — '+visible.length);
      if (ySummary.length) summary.push('ЯНАО · '+ySummary.join(' · '));
      const focusedZone=activeZone();
      if (base==='Карелия') node('h3','Карелия',detail);
      if (summary.length) node('p',summary.join(' · '),detail);
      else if (['central','east'].includes(focusedZone))
        node('p','В этом выпуске расписание для '+(focusedZone==='central'?'Центральной':'Восточной')+' зоны ещё не собрано.',detail);
      else node('p','Для выбранного сочетания нет подтверждённых линий.',detail);
      if (base==='Карелия') {
        node('p','Бесовец находится за границей АЗРФ. Для арктических муниципалитетов Карелии опубликованные регулярные пассажирские рейсы на эту зиму не подтвердились.',detail,'text-small');
        links(['karAirport','karPads','karStrategy'],detail);
      }
      if (phase==='27' && ['all','west'].includes(focusedZone) && (layer==='all' || layer==='local') && (base==='all' || base==='Нарьян-Мар'))
        node('p','Местное расписание Нарьян-Мара на январь–март 2027 в проверенных публикациях пока отсутствует.',detail,'text-small text-muted');
    }

    function selectRoute(id) {
      selection=id;
      pointSelection='';
      regionSelection='';
      routeInput.value=id;
      refresh();
      save();
    }
    function selectRegion(id,refit) {
      if (id==='yamal') {
        openYanao();
        return;
      }
      if (id==='kar') {
        chooseBase('Карелия');
        return;
      }
      selection='';
      pointSelection='';
      routeInput.value='';
      regionSelection=id;
      if (refit) {
        extent=id;
        zone=zoneByRegion[id];
        syncFilters(true);
      } else refresh();
      save();
    }
    for (const [key,group] of Object.entries(zones)) {
      const area=node('div','',regionLegend,'winter-zone-legend');
      area.dataset.zoneLegend=key;
      node('p',group.name,area,'text-small winter-zone-title');
      const items=node('div','',area,'viz-row');
      for (const id of group.regions) {
        const info=regionInfo[id];
        const button=node('button','',items,'btn');
        button.type='button';
        button.dataset.region=id;
        button.setAttribute('aria-pressed','false');
        const sample=node('span','',button,'winter-swatch');
        sample.style.setProperty('--region-color','var(--area-'+id+')');
        sample.setAttribute('aria-hidden','true');
        button.setAttribute('aria-label',info.name);
        button.append(document.createTextNode(id==='khmao'?'ХМАО — Югра':info.name));
        button.addEventListener('click',()=>selectRegion(id,true));
      }
    }
    zoneControls.querySelectorAll('[data-zone]').forEach(button=>button.addEventListener('click',()=>{
      zone=normalizeZone(button.dataset.zone);
      extent='arctic';
      base='all';
      if (['karAccess','karSeason'].includes(layer)) layer='all';
      selection='';
      pointSelection='';
      regionSelection='';
      syncFilters(true);
      save();
    }));
    function openYanao() {
      if (extent==='yanao') return;
      extent='yanao';
      base='all';
      layer='all';
      selection='';
      pointSelection='';
      regionSelection='';
      syncFilters(true);
      save();
    }
    yCityInput.addEventListener('change',()=>{
      yCity=normalizedYCity(yCityInput.value);
      selection='';
      pointSelection='';
      syncFilters(true);
      save();
    });
    function changeProjectFilters() {
      wpHub=normalizeWpHub(wpHubInput.value);
      wpLayer=normalizeWpLayer(wpLayerInput.value);
      wpDestination=normalizeWpDestination(wpDestinationInput.value);
      wpAircraft=normalizeWpAircraft(wpAircraftInput.value);
      selection='';
      pointSelection='';
      regionSelection='';
      syncFilters(true);
      save();
    }
    wpHubInput.addEventListener('change',changeProjectFilters);
    wpLayerInput.addEventListener('change',changeProjectFilters);
    wpDestinationInput.addEventListener('change',changeProjectFilters);
    wpAircraftInput.addEventListener('change',changeProjectFilters);
    root.querySelectorAll('[data-extent]').forEach(button=>button.addEventListener('click',()=>{
      if (button.dataset.extent==='westProject') {
        if (extent==='westProject') return;
        extent='westProject';
        selection='';
        pointSelection='';
        regionSelection='';
        syncFilters(true);
        save();
        return;
      }
      if (button.dataset.extent==='yanao') {
        openYanao();
        return;
      }
      extent=button.dataset.extent;
      if (extent==='arctic') zone='all';
      regionSelection='';
      syncFilters(true);
      save();
    }));
    function chooseBase(value) {
      base=value;
      extent='network';
      if (value==='Карелия' && !['all','regional','local','karAccess','karSeason'].includes(layer)) layer='all';
      if (value!=='Карелия' && ['karAccess','karSeason'].includes(layer)) layer='all';
      selection='';
      pointSelection='';
      regionSelection='';
      syncFilters(true);
      save();
    }
    root.querySelectorAll('[data-base]').forEach(button => button.addEventListener('click',()=>chooseBase(button.dataset.base)));
    periodInput.addEventListener('change',() => {
      phase=periodInput.value;
      syncFilters(true);
      save();
    });
    layerInput.addEventListener('change',() => {
      layer=layerInput.value;
      if (['karAccess','karSeason'].includes(layer)) {
        base='Карелия';
        extent='network';
      }
      regionSelection='';
      syncFilters(true);
      save();
    });
    routeInput.addEventListener('change',() => selectRoute(routeInput.value));
    root.querySelectorAll('[data-zoom]').forEach(button => button.addEventListener('click',() => {
      if (button.dataset.zoom==='fit') svg.call(zoom.transform,d3.zoomIdentity);
      else svg.call(zoom.scaleBy,button.dataset.zoom==='in'?1.5:1/1.5);
    }));
    function updateRouteVisibility() {
      root.classList.toggle('winter-routes-hidden', routesHidden);
      routeToggle.textContent = routesHidden ? 'Показать рейсы' : 'Скрыть рейсы';
      lineLegend.hidden = routesHidden || visible.length === 0;
      svg.attr('aria-label', routesHidden
        ? 'Географическая карта с границами регионов'
        : 'Географическая карта маршрутов. Доступный список маршрутов находится над картой.');
    }
    routeToggle.addEventListener('click', () => {
      routesHidden = !routesHidden;
      updateRouteVisibility();
      save();
    });
    function updateFullscreenLabel() {
      const active=document.fullscreenElement===root || root.classList.contains('winter-expanded');
      fullButton.textContent=active?'Свернуть карту':'На весь экран';
      fullButton.setAttribute('aria-pressed',String(active));
    }
    fullButton.addEventListener('click',async ()=>{
      if (document.fullscreenElement===root) {
        await document.exitFullscreen();
      } else if (root.classList.contains('winter-expanded')) {
        root.classList.remove('winter-expanded');
      } else if (document.fullscreenEnabled && root.requestFullscreen) {
        try { await root.requestFullscreen(); }
        catch { root.classList.add('winter-expanded'); }
      } else {
        root.classList.add('winter-expanded');
      }
      updateFullscreenLabel();
    });
    document.addEventListener('fullscreenchange',updateFullscreenLabel);
    document.addEventListener('keydown',event=>{
      if (event.key==='Escape' && root.classList.contains('winter-expanded')) {
        root.classList.remove('winter-expanded');
        updateFullscreenLabel();
        fullButton.focus();
      }
    });
    function showEditor() {
      if (extent!=='westProject') root.querySelector('[data-extent="westProject"]').click();
      editor.open(selection);
    }
    root.querySelector('[data-open-editor]').addEventListener('click',showEditor);
    publishedToggle.addEventListener('click',()=>{
      showPublished=!showPublished;
      applyProject(showPublished ? editor.published : editor.workspace);
      selection='';
      pointSelection='';
      syncFilters(true);
      save();
    });
    editor.onApplied=(workspace,nextRouteId)=>{
      showPublished=false;
      applyProject(workspace);
      extent='westProject';
      regionSelection='';
      pointSelection='';
      if (nextRouteId) {
        const added=workspace.routes.find(route=>route.id===nextRouteId);
        if (added) {
          wpLayer='all';
          if (!matchesProjectDestination(added)) wpDestination='all';
          if (wpAircraft!=='all' && !projectRange(added,points)?.eligible.includes(wpAircraft)) wpAircraft='all';
          if (wpHub!=='all' && !wpHubs[wpHub].some(name=>added.names.includes(name))) wpHub='all';
        }
      }
      routesHidden=false;
      selection=nextRouteId||selection;
      syncFilters(true);
      save();
    };
    const coverage=root.querySelector('[data-coverage-content]');
    const caveats=node('ul','',coverage,'text-small');
    [
      'Талаги. Пять регулярных направлений по России в зимней выгрузке аэропорта.',
      'Васьково. Две таблицы перевозчика охватывают 25.10–30.12.2026 и 04.01–27.03.2027. Связи с совпадающими временами прибытия показаны пунктиром.',
      'Нарьян-Мар. Местные рейсы подтверждены на октябрь–декабрь 2026. По январю–марту 2027 доступен тарифный перечень, календарь местных вылетов требует подтверждения.',
      'Цветом выделена сухопутная АЗРФ. Западная, Центральная и Восточная зоны — рабочее деление маршрутного проекта.',
      'В ЯНАО опубликованные пассажирские линии показаны по расписаниям аэропортов и перевозчиков. Субсидии и летние планы доступны в отдельном слое, а вахтовые линии — в своём.',
      'График Западной зоны охватывает северо-западное плечо. Сеть Бесовца, наземные связи Карелии и сезонная навигация доступны по кнопке «Карелия».',
      'Петрозаводск — Мурманск есть в плане с мая 2027. По связи с Талагами идут обсуждения. Зимних прямых рейсов не найдено.',
      'В зимнем расписании на Соловки выполняются рейсы из Васьково. Подтверждённая навигация из Рабочеостровска и сезонный трансфер из Беломорска показаны в отдельном слое.',
      'Мурманская область. Мурманск и Хибины показаны по сезонным расписаниям. Даты местных рейсов различаются по муниципалитетам. Вахтовая Сабетта доступна в слое «Чартеры».',
      'Линии соединяют пункты по расписанию и показывают схему сообщения. Пунктир также обозначает условные посадки и маршруты. Часть местных точек привязана к населённым пунктам.'
    ].forEach(value=>node('li',value,caveats));
    links(['yDistrict','yHubs','yAirports','yPlaces','arh','vk26','vk27','naoOriginal','nnm','mmkOfficial','kvk','umbaPlan','lovContract','karWinter','karKgd','karStrategy','karArh','karBus','coord','town','ros','region','earth','arcticLaw','geoSubregions','murBound'],coverage);
    syncFilters(false);
    new ResizeObserver(() => {
      const newWidth=chart.clientWidth, newHeight=chart.clientHeight;
      if (!newWidth || !newHeight || (width===newWidth && height===newHeight)) return;
      width=newWidth;
      height=newHeight;
      svg.attr('width',width).attr('height',height);
      drawMap();
    }).observe(chart);
  })().catch(error=>{
    const area=document.querySelector('#winter-network [data-detail]');
    area.textContent=window.location.protocol==='file:'
      ? 'Для просмотра с диска запустите локальный сервер по инструкции в README.'
      : 'Не удалось загрузить карту. Обновите страницу, чтобы повторить загрузку.';
    console.error(error);
  });
