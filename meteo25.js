/* MeteoAle · soggiorno. Edizione per Safari 12, Borgo Valbelluna (ora locale italiana).
   Un solo bollettino per orologio e dettaglio. Le misure ARPAV sono indipendenti. */
(function(){
  "use strict";
  var archivio="beppiani.meteo25."+LAT+"."+LON, dati=null, misura=null, minuto=60000, attesa=false, errore=false;
  var visibile=false, indice=0, radar=false, ultimoTentativo=0, scenaAttuale="", ore=[], pressione=false;
  var url="https://api.open-meteo.com/v1/forecast?latitude="+LAT+"&longitude="+LON+
    "&timezone=Europe%2FRome&forecast_days=7&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day,precipitation,snowfall"+
    "&hourly=temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,wind_gusts_10m"+
    "&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,sunrise,sunset"+
    "&minutely_15=precipitation,snowfall&forecast_minutely_15=24";
  var stazioni="https://api.arpa.veneto.it/REST/v1/meteo_meteogrammi?orario=0&rete=MGRAMMI&coordcd=18";
  function num(v){return typeof v==="number"&&isFinite(v);}
  function val(v,u){return num(v)?Math.round(v)+u:"–";}
  function gr(v){return val(v,"°");}
  function ora(t){var d=new Date(t);return due(d.getHours())+":"+due(d.getMinutes());}
  function iso(t){var d=new Date(t);return d.getFullYear()+"-"+due(d.getMonth()+1)+"-"+due(d.getDate());}
  function data(t){return new Date(t).getDate()+"/"+due(new Date(t).getMonth()+1)+" "+ora(t);}
  function istante(t){return typeof t==="string"?Date.parse(t.slice(0,16)+":00"):NaN;}
  function valido(f){
    function gruppo(g,keys,n){return g&&Array.isArray(g.time)&&g.time.length>=n&&keys.split(" ").every(function(k){return Array.isArray(g[k])&&g[k].length===g.time.length;});}
    return f&&f.current&&num(f.current.temperature_2m)&&num(istante(f.current.time))&&
      gruppo(f.hourly,"temperature_2m precipitation precipitation_probability weather_code snowfall wind_gusts_10m",48)&&
      gruppo(f.daily,"temperature_2m_min temperature_2m_max precipitation_probability_max weather_code sunrise sunset",2)&&
      gruppo(f.minutely_15,"precipitation snowfall",2);
  }
  function tipo(c){
    if(!num(c))return "ignoto";
    if(c>=95)return "temporale";
    if((c>=71&&c<=77)||c===85||c===86)return "neve";
    if(c>=51)return "pioggia";
    if(c>=45)return "nebbia";
    return c===0?"sole":c===3?"nuvole":"variabile";
  }
  function descr(c){
    return ({sole:"Sereno",nuvole:"Coperto",variabile:c===1?"Poco nuvoloso":"Nubi sparse",pioggia:c<60?"Pioviggine":c===61?"Pioggia debole":c>=80?"Rovesci":"Pioggia",neve:"Neve",nebbia:"Nebbia",temporale:"Temporale",ignoto:"Dati parziali"})[tipo(c)];
  }
  function icona(c,buio){
    var t=tipo(c),s='<svg viewBox="0 0 42 42" role="img" aria-label="'+descr(c)+'" fill="none" stroke-width="2.1" stroke-linecap="round">';
    if(t==="sole"||t==="variabile"){
      s+='<g transform="'+(t==="sole"?'translate(5 5)':'translate(0 0) scale(.8)')+'">';
      s+=buio?'<path d="M22 3A14 14 0 1 0 30 23A15 15 0 0 1 22 3" fill="#ffe1a3"/>':'<circle cx="16" cy="16" r="9" fill="#ffd178"/><path stroke="#ffd178" d="M16 1v3m0 24v3M1 16h3m24 0h3M5 5l2 2m18 18 2 2M5 27l2 -2M25 7l2 -2"/>';
      s+="</g>";
    }
    if(t==="ignoto")s+='<path d="M14 21h14" stroke="#ccc"/>';
    else if(t!=="sole")s+='<path d="M11 28a7.5 7.5 0 0 1-1-15 11 11 0 0 1 21 2 6.6 6.6 0 0 1 0 13Z" fill="#d0dfef" stroke="#d0dfef"/>';
    if(t==="pioggia")s+='<path stroke="#73bfff" d="M12 32l-2 5m11-5-3 7m12-7-2 5"/>';
    if(t==="neve")s+='<path stroke="#fff" d="M10 34h4m-2 -2v4m7 1h4m-2 -2v4m7 -5h4m-2 -2v4"/>';
    if(t==="temporale")s+='<path fill="#ffbe56" d="M21 20h8l-7 9h6L14 42l5-11h-6Z"/>';
    if(t==="nebbia")s+='<path stroke="#97a7b9" d="M6 32h24M11 37h24"/>';
    return s+"</svg>";
  }
  // Scena vettoriale illustrativa. Il cielo cambia con il meteo, senza animazioni continue.
  function scena(tipo,notte) {
    var neve=tipo==="neve", acqua=tipo==="pioggia"||tipo==="temporale", coperto=acqua||neve||tipo==="nuvole"||tipo==="nebbia";
    var cielo=notte?(coperto?"#19253d":"#102244"):(coperto?"#536a84":"#3785bb");
    var luce=notte?(coperto?"#867e94":"#876d91"):(coperto?"#c7c8ce":"#ffe6b7");
    var seed=947, i,x,y;
    function caso(){seed=seed*16807%2147483647;return seed/2147483647;}
    function p(path,c,a){return '<path d="'+path+'" fill="'+c+'" opacity="'+(a||1)+'"/>';}
    function dot(x,y,r,c,a){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+(a||1)+'"/>';}
    var s='<svg viewBox="0 0 1000 240" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>'+
      '<linearGradient id="wSky" x2="0" y2="1"><stop stop-color="'+cielo+'"/><stop offset="1" stop-color="'+luce+'"/></linearGradient>'+
      '<linearGradient id="wLake" x2="0" y2="1"><stop stop-color="'+luce+'"/><stop offset="1" stop-color="'+(notte?'#223c58':'#5389a8')+'"/></linearGradient>'+
      '<radialGradient id="wGlow"><stop stop-color="#fff5c1" stop-opacity=".68"/><stop offset="1" stop-color="#fff3cd" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="1000" height="240" fill="url(#wSky)"/>';
    if(notte&&!coperto)for(i=0;i<60;i++)s+=dot(340+Math.floor(caso()*650),Math.floor(caso()*110),i%4?0.7:1.3,'#fffae2',.76);
    if(!coperto)s+=dot(658,58,87,"url(#wGlow)")+dot(658,58,21,"#fff4d2")+(notte?dot(667,51,18,"#3d4865"):"");
    if(tipo!=="sole") for(i=0;i<6;i++)s+='<g transform="translate('+(i*186-65)+' '+(10+Math.round(caso()*54))+') scale('+(coperto?1.35:0.76)+' 1)">'+p('M0 16 Q18 6 46 9 Q81 -16 117 3 Q141 0 159 14 L208 19 L0 19Z','#f0f3ff',notte ? .13:.33)+'</g>';
    s+=p('M0 45L340 105 410 55 451 91 487 79 558 132 617 104 634 108 665 85 711 107 750 72 847 125 957 59 1000 92V205H0Z',notte?'#444969':'#8298af');
    s+=p('M163 176L352 65 364 73 389 54 409 71 438 77 468 41 493 65 506 49 533 79 545 73 575 108 597 115 640 161 744 83 768 89 803 48 818 56 834 35 847 54 865 56 881 79 912 98 924 91 970 112 1000 85V210H0Z',notte?'#2f3955':'#4c6a89');
    s+=p('M468 41L430 122 475 82 489 97 506 49 533 79 545 73 575 108 597 115 632 163 472 149 389 54 409 71 438 77Z M834 35L790 139 849 102 863 121 899 103 881 79 865 56 847 54Z M803 48L774 107 735 137 768 89Z',notte?'#596583':'#92acbd');
    s+=p('M426 91L468 41 493 65 506 49 533 79 545 73 562 94 543 82 539 96 510 68 503 91 499 76 490 82 472 57 454 90 458 64Z M769 88L803 48 818 56 834 35 847 54 865 56 878 76 852 62 854 74 835 52 817 83 823 62 810 74 805 57Z',notte?'#b4bfd2':'#f3f2ea');
    s+=p('M0 138Q270 65 471 123T737 135Q931 68 1000 122V211H0Z',notte?'#242f48':'#3e5b6d');
    s+=p('M0 195 Q372 88 573 167 Q630 186 795 143 T1000 107 V240H0Z',notte?'#162238':'#2e5056');
    s+=p('M378 183H855L950 240H316Z','url(#wLake)');
    for(i=0;i<34;i++)s+=p('M'+(439+Math.round(caso()*372))+' '+(185+Math.round(caso()*55))+'h'+(3+Math.round(caso()*36))+'v1h-35Z','#ffebbb',.3);
    function pin(x,y,h,c){return '<g transform="translate('+x+' '+y+') scale('+h/30+')">'+p('M0 -30L-5 -16H-3L-7 -8H-4L-9 0H9L4 -8H7L3 -16H5Z',c)+'</g>';}
    for(i=0;i<98;i++){x=350+i*7;y=Math.round(182-0.085*Math.abs(x-628));s+=pin(x,y,7+Math.round(caso()*20),notte?'#182337':'#244049');}
    s+=p('M0 120L419 154 552 190 430 197 600 216 469 240H0Z M1000 126Q828 157 704 187L829 194 753 207 1000 239Z',notte?'#142034':'#2a4949');
    function maison(x,y,f,campanile){
      var a='<g transform="translate('+x+' '+y+') scale('+f+')">';
      if(campanile)a+=p('M2 -16V-46H14V-16Z','#d4be9e')+p('M0 -46L8 -76 16 -46Z','#151e33')+dot(8,-40,2.4,'#ffe9a8');
      return a+p('M0 0V-16L13 -28 26 -16H54V0Z',notte?'#89685c':'#f0d7b4')+p('M26 -16H54V0H26Z',notte?'#5e4d4b':'#b58665')+p('M-3 -15L12 -30H42L58 -15H25L12 -26 0 -15Z',neve?'#cddbe7':'#422e36')+p('M5 -12h5v6h-5Z M15 -12h5v6h-5Z M32 -12h5v6h-5Z M43 -12h5v6h-5Z',notte?'#ffdc8a':'#454555')+'</g>';
    }
    s+=maison(779,180,.59,false)+maison(813,179,1.05,true)+maison(870,171,.68,false)+maison(909,167,.9,false);
    for(i=0;i<6;i++)s+=p('M'+(808+i*6)+' 197l2 9h-3Z','#ffca72',.57);
    s+=p('M0 154Q326 148 570 240H0Z M1000 176Q903 211 704 240H1000Z',notte?'#0c1826':'#152f37');
    for(i=0;i<38;i++){x=i<23?244+i*13:838+(i-23)*13;y=x<600?Math.round(163+.29*(x-300)):Math.round(235-.25*(x-838));s+=pin(x,y,24+Math.round(caso()*63),notte?'#0c1826':'#152f37');}
    if(neve||acqua)for(i=0;i<93;i++){x=Math.round(caso()*1000);y=Math.round(caso()*240);s+=neve?dot(x,y,1+i%3*.55,'#fff',.72):p('M'+x+' '+y+'l-5 12 1 0 5 -12Z','#b7dafa',.57);}
    if(tipo==="nebbia")s+=p('M0 99H1000V136H0Z M0 151H1000V173H0Z','#f0f1f3',.24);
    return s+'</svg>';
  }

  // Gli accumuli sono riferiti all'intervallo appena concluso. Le ore di inizio e fine sono indicative.
  function prossima(f,oraMs){
    var serie=[],fine=0,acc=0;
    function aggiungi(h,step){
      h.time.forEach(function(t,i){
        var b=istante(t),a=b-step;
        if(!num(b)||b<=oraMs||a>=oraMs+24*60*minuto||b<=fine)return;
        if(!num(h.precipitation[i]))return;
        a=Math.max(oraMs,a,fine);
        if(b>a){serie.push({a:a,b:b,p:h.precipitation[i],n:h.snowfall[i]});fine=b;acc+=b-a;}
      });
    }
    aggiungi(f.minutely_15,15*minuto);aggiungi(f.hourly,60*minuto);
    for(var i=0;i<serie.length;i++){
      var v=serie[i];
      if(!(v.p>0||v.n>0))continue;
      var nome=v.n>0?"Neve":"Pioggia",j=i+1;
      while(j<serie.length&&(serie[j].p>0||serie[j].n>0)&&serie[j].a===serie[j-1].b&&((serie[j].n>0)===(v.n>0)))j++;
      var dom=iso(v.a)!==iso(oraMs),start=v.a===oraMs?"in corso":(dom?"domani ":"")+"dalle "+ora(v.a);
      if(v.a===oraMs&&(Math.abs(istante(f.current.time)-oraMs)>30*minuto||!(f.current.precipitation>0||f.current.snowfall>0)))start="possibile a breve";
      var end=j<serie.length&&serie[j].a===serie[j-1].b?" fino alle "+ora(serie[j].a):"";
      if(end&&iso(serie[j].a)!==iso(v.a))end=" fino a domani alle "+ora(serie[j].a);
      return nome+" "+start+end;
    }
    return acc>=23*60*minuto?"Niente pioggia prevista nelle 24 ore":"Precipitazioni · dati parziali";
  }
  function avvisiLocali(f,inizio){
    var hh={},h=f.hourly;
    Object.keys(h).forEach(function(k){hh[k]=h[k].slice(inizio,inizio+36);});
    var a=calcolaAvvisi(hh);
    if(hh.temperature_2m.some(function(t){return num(t)&&t<=0;})){
      if(!a.some(function(t){return t.indexOf("Gelo")===0;}))a.push("Possibile gelo · controlla il parabrezza prima di partire");
    }
    return a.map(function(t){
      if(/raffiche/i.test(t))return t+" · Ripara le tende esterne";
      if(/^Gelo/.test(t))return t+" · Valuta di coprire l’auto";
      return t;
    });
  }
  function leggiMisura(j){
    var migliore=null,punti=1e6;
    if(!dati||!Array.isArray(j.data))return;
    j.data.forEach(function(r){
      var dist=Math.sqrt(Math.pow((r.latitudine-LAT)*111.2,2)+Math.pow((r.longitudine-LON)*77.2,2));
      var dislivello=Math.abs(r.quota-dati.f.elevation), t=istante(r.dataora),gradi=parseFloat(r.valore);
      var voto=dist+dislivello/50;
      if(dist<=15&&dislivello<=150&&voto<punti&&num(gradi)&&gradi>-60&&gradi<65&&t<=Date.now()+minuto&&t>Date.now()-95*minuto){
        migliore={nome:String(r.nome_stazione),t:t,temp:gradi};punti=voto;
      }
    });
    if(migliore){misura=migliore;salva();disegna();}
  }
  function salva(){try{localStorage.setItem(archivio,JSON.stringify({d:dati,m:misura}));}catch(e){}}
  function aggiorna(forza){
    var adesso=Date.now();
    if(attesa||document.hidden||(!forza&&adesso-ultimoTentativo<4*minuto))return;
    if(!forza&&dati&&adesso-dati.t<15*minuto&&!errore&&dati.f.daily.time[0]===iso(adesso))return;
    attesa=true;ultimoTentativo=adesso;
    if(!radar){
      $("wRefresh").disabled=true;$("wRefresh").textContent="Attendi…";
    }
    function fine(f){
      attesa=false;if(!radar){$("wRefresh").disabled=false;$("wRefresh").textContent="↻  Aggiorna dati";}
      errore=!valido(f)||Math.abs(istante(f.current.time)-Date.now())>90*minuto;
      if(!errore){dati={t:Date.now(),f:f};salva();get(stazioni,leggiMisura,function(){});}
      disegna();
    }
    get(url,fine,function(){fine(null);});
  }
  function mostraOre(){
    var i=indice*8, righe=ore.slice(i,i+8),primo=righe[0];
    $("wPrev").disabled=i===0;$("wNext").disabled=i+8>=ore.length;
    var ultimo=righe.length?righe[righe.length-1].t:null;
    $("wPeriod").textContent=primo?(iso(primo.t)===iso(Date.now())?"Oggi":"Domani")+" · "+ora(primo.t)+" – "+(iso(primo.t)!==iso(ultimo)?"domani ":"")+ora(ultimo):"Dati mancanti";
    $("wStrip").innerHTML=righe.map(function(o,j){
      return '<div>'+(i+j===0?"Ora":ora(o.t))+icona(o.c,o.buio)+'<b>'+gr(o.temp)+'</b><small>'+val(o.p,"%")+'</small></div>';
    }).join("");
  }
  function dettagli(f,k,giorno,stale){
    var d=f.daily,h=f.hourly,c=f.current,range=[];
    ore=[];
    for(var i=k;i<k+24&&i<h.time.length-1;i++){
      var t=istante(h.time[i]),j=d.time.indexOf(iso(t));
      ore.push({t:t,temp:i===k&&!stale?c.temperature_2m:h.temperature_2m[i],c:i===k&&!stale?c.weather_code:h.weather_code[i+1],p:h.precipitation_probability[i+1],buio:t<istante(d.sunrise[j])||t>=istante(d.sunset[j])});
    }
    mostraOre();
    var estremi=d.temperature_2m_min.concat(d.temperature_2m_max).filter(num);
    var lo=Math.min.apply(null,estremi),hi=Math.max.apply(null,estremi);
    for(i=giorno;i<d.time.length;i++){
      var a=d.temperature_2m_min[i],b=d.temperature_2m_max[i],bar="";
      if(num(a)&&num(b))bar='<em style="left:'+((a-lo)/Math.max(1,hi-lo)*96)+'%;width:'+(4+(b-a)/Math.max(1,hi-lo)*96)+'%"></em>';
      var dt=new Date(d.time[i]+"T12:00:00");
      range.push('<div class="wRow"><b>'+(i===giorno?"Oggi":GIORNI[dt.getDay()]+" "+dt.getDate())+'</b>'+icona(d.weather_code[i],false)+'<small>'+val(d.precipitation_probability_max[i],"%")+'</small><span>'+gr(a)+'</span><i>'+bar+'</i><strong>'+gr(b)+'</strong></div>');
    }
    $("wDays").innerHTML="<h2>La settimana</h2>"+range.join("");
    function orario(v){return num(istante(v))?ora(istante(v)):"–";}
    var righe=[["Percepita",stale?"–":gr(c.apparent_temperature)],["Umidità",stale?"–":val(c.relative_humidity_2m,"%")],["Vento",stale?"–":val(c.wind_speed_10m," km/h")],["Alba",orario(d.sunrise[giorno])],["Tramonto",orario(d.sunset[giorno])],["Prob. pioggia",val(d.precipitation_probability_max[giorno],"%")],["Dati modello",stale?data(istante(c.time)):orario(c.time)]];
    $("wStats").innerHTML="<h2>Oggi in valle</h2>"+righe.map(function(r){return '<div class="wRow"><span>'+r[0]+'</span><strong>'+r[1]+'</strong></div>';}).join("");
  }
  function disegna(){
    var now=Date.now(),f=dati&&dati.f, giorno=f?f.daily.time.indexOf(iso(now)):-1;
    var eta=dati?now-dati.t:Infinity, offline=errore||navigator.onLine===false||eta>35*minuto;
    var k=0,av=[],home=$("wHome"), testo=$("wNow");
    if(f)while(k+1<f.hourly.time.length&&istante(f.hourly.time[k+1])<=now)k++;
    if(!f||giorno<0||eta< -minuto||eta>24*60*minuto||!num(istante(f.hourly.time[k]))){
      home.textContent=!dati&&!errore?"MeteoAle · Caricamento…":"Meteo non aggiornato · Apri e riprova ›";
      testo.textContent=!dati&&!errore?"Carico le previsioni…":"Previsioni non disponibili. Controlla la rete e tocca Aggiorna.";
      $("wDetail").hidden=true;$("wAlerts").textContent="";$("wScene").innerHTML="";scenaAttuale="";
      mostraAvvisi([]);return;
    }
    var c=f.current,d=f.daily,stale=eta>35*minuto,uso=!stale&&misura&&num(misura.temp)&&now-misura.t<95*minuto&&now>=misura.t;
    var temp=stale?f.hourly.temperature_2m[k]:uso?misura.temp:c.temperature_2m;
    var cod=stale?f.hourly.weather_code[k]:c.weather_code,notte=now<istante(d.sunrise[giorno])||now>=istante(d.sunset[giorno]);
    var limiti="Min "+gr(d.temperature_2m_min[giorno])+" · Max "+gr(d.temperature_2m_max[giorno]);
    var pioggia=prossima(f,now), timbro=offline?"Copia del "+data(dati.t):"Agg. "+ora(dati.t);
    if(!stale)av=avvisiLocali(f,k);
    if(/[?&]avvisi=prova/.test(location.search))av=["Prova · Raffiche fino a 62 km/h domani","Prova · Neve domani sera"];
    mostraAvvisi(av.map(function(a){return a.split(" · Ripara")[0].split(" · Valuta")[0];}));
    home.innerHTML=icona(cod,notte)+"<b>"+gr(temp)+"</b><span>"+descr(cod)+" · "+limiti+"<small>"+pioggia+" · "+timbro+"</small></span><i>›</i>";
    if(!visibile||radar)return;
    $("wDetail").hidden=false;
    var key=tipo(cod)+(notte?"n":"g");
    if(scenaAttuale!==key){$("wScene").innerHTML=scena(tipo(cod),notte);scenaAttuale=key;}
    testo.innerHTML="<h1>Borgo Valbelluna</h1>"+'<div class="wTemp"><b>'+gr(temp)+'</b><div><strong>'+descr(cod)+'</strong>'+limiti+'</div></div><div id="wRain">'+pioggia+'</div><small></small>';
    testo.querySelector("small").textContent=timbro+" · "+(uso?"ARPAV "+misura.nome+" alle "+ora(misura.t):"Temperatura prevista");
    if(offline)av.unshift("Dati salvati il "+data(dati.t)+". "+(stale?"Avvisi sospesi fino all’aggiornamento.":"Aggiornamento non disponibile."));
    $("wAlerts").innerHTML=av.map(function(a){return "<div>"+esc(a)+"</div>";}).join("");
    dettagli(f,k,giorno,stale);
  }
  // Una sola tessera RainViewer centrata sulle coordinate del pannello, zoom 7.
  var fotogrammi=[],posizione=0,sequenza=0,ultimoRadar=0;
  function riferimenti(){
    var scala=512*128/360,rad=Math.PI/180;
    function nord(lat){return Math.log(Math.tan(Math.PI/4+lat*rad/2))/rad;}
    var s='<svg viewBox="0 0 512 512" aria-hidden="true"><g fill="none" stroke="#eaf3ff" stroke-opacity=".22">';
    [25,50,100].forEach(function(km){s+='<circle cx="256" cy="256" r="'+(scala*km/(111.32*Math.cos(LAT*rad)))+'"/>';});
    s+='<path d="M256 0v512M0 256h512" stroke-dasharray="3 7"/></g><g fill="#fff" font-family="Helvetica,Arial" text-anchor="middle" font-size="15">';
    var posti=[[46.5,12.14,"Cortina"],[46.14,12.22,"Belluno"],[46.07,11.12,"Trento"],[45.67,12.24,"Treviso"],[45.44,12.33,"Venezia"],[45.55,11.54,"Vicenza"],[45.96,12.66,"Pordenone"],[46.49,11.35,"Bolzano"],[LAT,LON,"Borgo Valbelluna"]];
    posti.forEach(function(r,i){
      var x=256+(r[1]-LON)*scala,y=256+(nord(LAT)-nord(r[0]))*scala,l=i===posti.length-1;
      s+='<g transform="translate('+x+' '+y+')"><circle r="'+(l?7:3)+'" stroke="#0c1625" stroke-width="2" fill="'+(l?'#ffcd70':'white')+'"/><text y="'+(l?25:-9)+'" stroke="#0e1625" stroke-width="4" stroke-linejoin="round">'+r[2]+'</text><text y="'+(l?25:-9)+'">'+r[2]+'</text></g>';
    });
    return s+'<text x="256" y="24">N ↑</text><text x="256" y="500">25 · 50 · 100 km</text></g></svg>';
  }
  function controlli(busy){
    $("wBack").disabled=busy||posizione===0;
    $("wAhead").disabled=busy||posizione>=fotogrammi.length-1;
    $("wLast").disabled=busy||!fotogrammi.length;
    $("wRefresh").disabled=radar?busy:attesa;
    $("wRefresh").textContent=$("wRefresh").disabled?"Attendi…":"↻  Aggiorna dati";
  }
  function problemaRadar(id){
    if(id!==sequenza||!radar)return;
    ++sequenza;$("wTile").innerHTML="";$("wStamp").textContent="Radar non disponibile. Riprova con Aggiorna.";controlli(false);
  }
  function immagine(p){
    var f=fotogrammi[p];if(!f)return;
    posizione=p;var id=++sequenza,img=new Image();
    controlli(true);$("wStamp").textContent="Carico il radar…";$("wTile").innerHTML="";
    var limite=setTimeout(function(){problemaRadar(id);},13000);
    img.alt="Precipitazioni intorno a Borgo Valbelluna";
    img.onload=function(){
      clearTimeout(limite);if(id!==sequenza||!radar)return;
      $("wTile").appendChild(img);
      var t=f.time*1000;
      $("wStamp").textContent=data(t)+(Date.now()-t>30*minuto?" · dato non recente":p===fotogrammi.length-1?" · ultima immagine":" · storico");
      controlli(false);
    };
    img.onerror=function(){clearTimeout(limite);problemaRadar(id);};
    img.src="https://tilecache.rainviewer.com"+f.path+"/512/7/"+LAT.toFixed(2)+"/"+LON.toFixed(2)+"/2/1_0.png";
  }
  function caricaRadar(){
    var id=++sequenza;controlli(true);$("wStamp").textContent="Cerco le immagini…";$("wTile").innerHTML="";
    get("https://api.rainviewer.com/public/weather-maps.json",function(o){
      if(!radar||id!==sequenza)return;
      if(!o||!o.radar||!Array.isArray(o.radar.past)){problemaRadar(id);return;}
      fotogrammi=o.radar.past.filter(function(f){return /^\/v2\/radar\/[a-zA-Z0-9_-]+$/.test(f.path)&&num(f.time);});
      if(!fotogrammi.length){problemaRadar(id);return;}
      ultimoRadar=Date.now();immagine(fotogrammi.length-1);
    },function(){problemaRadar(id);});
  }
  function toggleRadar(si){
    radar=si;++sequenza;$("wRadar").textContent=si?"‹  Meteo":"◎  Radar";$("wRadar").setAttribute("aria-pressed",String(si));
    $("wScroll").hidden=si;$("wRadarView").hidden=!si;controlli(false);
    if(si){
      $("wRadarView").scrollTop=0;$("wLabels").innerHTML=riferimenti();
      if(fotogrammi.length&&Date.now()-ultimoRadar<5*minuto)immagine(fotogrammi.length-1);else caricaRadar();
    }else{$("wTile").innerHTML="";disegna();}
  }
  $("wRadar").onclick=function(){toggleRadar(!radar);};
  $("wBack").onclick=function(){immagine(posizione-1);};
  $("wAhead").onclick=function(){immagine(posizione+1);};
  $("wLast").onclick=function(){immagine(fotogrammi.length-1);};

  function pagina(aperta){
    visibile=aperta;indice=0;pressione=false;
    if(radar)toggleRadar(false);
    if(aperta){$("wScroll").scrollTop=0;disegna();aggiorna(false);}
  }
  $("wHome").onclick=function(){vai(attive.indexOf($("s2")));};
  $("wCasa").onclick=function(){vai(indiceHome());};
  $("wRefresh").onclick=function(){if(radar)caricaRadar();else aggiorna(true);};
  $("wPrev").onclick=function(){if(indice>0){indice--;mostraOre();}};
  $("wNext").onclick=function(){if((indice+1)*8<ore.length){indice++;mostraOre();}};
  $("s2").addEventListener("touchstart",function(){pressione=true;},false);
  ["touchend","touchcancel"].forEach(function(nome){document.addEventListener(nome,function(){pressione=false;},false);});
  ["wScroll","wRadarView"].forEach(function(id){$(id).addEventListener("scroll",function(){if(visibile)usato();},false);});
  window.Meteo25={risveglio:riprendi,pagina:pagina,inUso:function(){return pressione;}};
  try{
    var memoria=JSON.parse(localStorage.getItem(archivio));
    if(memoria&&memoria.d&&num(memoria.d.t)&&valido(memoria.d.f)&&memoria.d.t<=Date.now()){dati=memoria.d;misura=memoria.m;}
  }catch(e){}
  function riprendi(){if(!document.hidden){disegna();aggiorna(false);}}
  document.addEventListener("visibilitychange",riprendi,false);
  window.addEventListener("online",function(){ultimoTentativo=0;if(errore)aggiorna(true);else riprendi();});
  window.addEventListener("offline",function(){errore=true;disegna();});
  setInterval(function(){if(!document.hidden&&!inRiposo){aggiorna(false);if(dati)disegna();}},minuto);
  visibile=attive[idx]===$("s2");riprendi();
})();
