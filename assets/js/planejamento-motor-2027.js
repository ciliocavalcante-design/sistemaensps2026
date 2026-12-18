// Motor compartilhado: planejamento docente e agenda 2027. O calendário, ranges e fields são fornecidos pelo módulo consumidor.
function formatDate(s){return s.split("-").reverse().join("/")}
function noteFor(date){return (calendar?.events?.[date]||[]).map(x=>String(x.text||"")).filter(Boolean).join(" · ")}
const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const add=(a,b)=>[a,b].filter(Boolean).join("\n");
function materialText(value){
 return String(value??"")
 .replace(/\bLA\b(?![À-ÿ])/g,"Livro SAS")
 .replace(/\bLivro do Aluno\b/gi,"Livro SAS")
 .replace(/\bLivro SAS\s+Livro\s+(\d+)/gi,"Livro SAS · Livro $1")
 .replace(/\b(?:pp?|p[áa]gs?)\.\s*(?=\d)/gi,"Pág. ")
 .replace(/\bPáginas? de referência\s*/gi,"Pág. ")
 .replace(/\bPáginas?:\s*/gi,"Pág. ")
 .replace(/\bq(?:s)?\.\s*(?=\d)/gi,"q. ");
}
function shortNote(value){return materialText(value)
 .replace(/Proposta pedagógica; conferir extensão e seção\.?/gi,"Conferir seção.")
 .replace(/Sugestão de distribuição; confirmar seções\/questões e extensão\.?/gi,"Conferir seção e questões.")
 .replace(/Distribuição sugerida; conferir seções, questões do Livro SAS e extensão\.?/gi,"Conferir seção e questões.")
 .replace(/Referência sugerida · validar\.\s*$/i,"Referência sugerida.")
 .trim()}
const cfgDefault={more:true,review:2};
function assessmentArea(a){
 const sub=norm(a.subject);
 if(/educacao fisica|ed\.?\s*fisica|projeto de vida/.test(sub))return "";
 if(/gramatica|literatura|interpret|ingles|redacao|praticas|linguagens/.test(sub))return "ling";
 if(/historia|geografia|filosofia|sociologia/.test(sub))return "hum";
 if(/matematica/.test(sub))return "mat";
 if(/biologia|fisica|quimica|ciencias/.test(sub))return "cie";
 return ""
}
function examDates(a,n,cal=calendar,allDays=false){
 const g=a.grade,sub=norm(a.subject),ef=g.endsWith("EF"),area=assessmentArea(a),ev=cal?.events||{},[from,to]=ranges[n-1],out={partial:[],final:[]};
 const category=ef?(/educacao fisica|ed\.?\s*fisica/.test(sub)?"":sub==="gramatica"||sub==="filosofia"?"gram":sub==="lpt"||sub==="redacao"?"red":/matematica|historia/.test(sub)?"mat":/geografia|ingles/.test(sub)?"geo":sub==="quimica"?"qui":/ciencias|paradid|biologia|fisica/.test(sub)?"cie":""):area;
 const dates=Object.entries(ev).sort().filter(([d])=>d>=from&&d<=to);
 const hasExplicitChem=kind=>dates.some(([,es])=>es.some(e=>{const t=norm(e.text);return (kind==="partial"?/av\. parcial/:/av\. bim/).test(t)&&/\bef(?: ii)?\s*(?:-\s*)?[^()]*\bqui(?:m)?\b/.test(t)}));
 for(const [date,events] of dates){
  for(const event of events){
   const t=norm(event.text),kind=/av\. parcial/.test(t)?"partial":/av\. bim/.test(t)?"final":null;
   const commonSim=/simulado\s+1[ºo]\s*e\s*2[ºo]\s*ano\s*em/.test(t);
   if(!kind&&!commonSim)continue;
   const k=kind||"final";let match=false,week=false,correctedText=event.text;
   if(!ef){
    if(!area)continue;
    const simulated=g==="3º EM"||g==="2º EM"&&n>=3||n===2&&k==="final"||n===4&&k==="final";
    if(simulated){
     const segment=g==="3º EM"?t.split("/").find(x=>/3[ºo]\s*(ano|em)/.test(x)):g==="2º EM"&&n===3?t.split("/").find(x=>/2[ºo]\s*ano/.test(x)&&/simulado/.test(x)):t.split("/").find(x=>/1[ºo]\s*e\s*2[ºo]\s*ano/.test(x)&&/simulado/.test(x));
     if(segment){const day=Number(segment.match(/([12])[ºo]\s*dia/)?.[1]);match=allDays||!day||day===(["ling","hum"].includes(area)?1:2);if(match)correctedText=event.text.split("/").find(x=>norm(x).trim()===segment.trim())?.trim()||event.text}
    }else if(kind&&n!==4){
     if(sub==="redacao")match=/redacao/.test(t)&&!/3[ºo]\s*ano/.test(t);
     else{
      const actual=t.match(/(?:^| - )(?:1[ºo]\s+)?em\s+(ling|hum|cie|mat)(?:\s|$)/)?.[1];
      // The 25 May event repeats EM Ling; the four-area sequence and EF Mat/Hist identify the missing humanidades slot.
      const correction=n===2&&date==="2027-05-25"&&actual==="ling"&&/ef mat\/hist/.test(t);
      match=(correction?"hum":actual)===area;
      if(match&&correction)correctedText=event.text.replace(/EM Ling/i,"EM Hum")+" · conferir área no calendário";
     }
    }
   }else if(category){
    const segment=t.match(/\bef(?: ii)?\s*(?:-\s*)?(.+?)(?: - | \(|$)/)?.[1]||"";
    if(g==="9º EF"&&/sim\s+(ling|hum|mat|cie)/.test(segment)){
     const sim=sub==="lpt"||sub==="gramatica"||sub==="ingles"||sub==="redacao"?"ling":sub==="filosofia"||sub==="historia"||sub==="geografia"?"hum":sub==="matematica"?"mat":"cie";
     match=segment.includes("sim "+sim);
     // Filosofia and paradidático have explicit EF components outside the simulated areas.
     if(sub==="filosofia"||sub==="paradidatico")match=sub==="filosofia"?/filo/.test(segment):/parad|pard/.test(segment);
    }else if(category==="red")match=/redacao/.test(t)&&!/3[ºo]\s*ano/.test(t)||/\bred\b/.test(segment);
    else if(sub==="quimica")match=/\bqui(?:m)?\b/.test(segment)||!hasExplicitChem(k)&&/cie/.test(segment);
    else match=segment.includes(category);
   }
   if(match){week=/nas aulas da semana/.test(t);if(!out[k].some(x=>x.date===date))out[k].push({date,week,text:correctedText})}
  }
 }
 return out
}
function sourceRows(a,n){const rows=n===1?(window.ENSPS_PLAN_SUGGESTIONS?.[a.grade+"|"+a.subject]||[]):[];if(!Array.isArray(a.stageOverrides?.[n]))return rows;const allowed=new Set(a.stageOverrides[n].map(c=>chapterNumber(c.title)));return rows.filter(r=>allowed.has(Number(r.chapter)))}
function makeBank(c){if(!c)return [];const result=[];if(c.pages)result.push((c.book||"Livro SAS")+" · páginas de referência "+c.pages);if(c.activities)result.push(...c.activities.split(/;\s*/).map(x=>x.trim()).filter(Boolean));return [...new Set(result.map(materialText))]}
const titles6={
 "LPT":["Aventura em quadrinhos","Viagem ao mundo da fantasia","Clima de mistério","De onde vêm as histórias? Com a palavra: os autores","Da vida real para os documentários"],
 "Matemática":["Sistemas de numeração","Operações com números naturais","Potenciação e radiciação","Divisibilidade","Máximo divisor comum e mínimo múltiplo comum"]
};
titles6["Gramática"]=titles6.LPT;
function cleanChapterTitle(v){return materialText(catalogTitle(v)).replace(/^(?:Cap(?:ítulo)?\.?|Aula|Módulo)\s*\d+\s*[-–—:.]?\s*/i,"").replace(/\s*[–—-]\s*encontro\s+\d+\/\d+\s*$/i,"").trim()}
// BNCC: chapter-level suggestions, not claims of individual skills taught.
function validCurriculumUnits(row){const u=row?.curriculumUnits;return Array.isArray(u)&&u.length&&u.map(x=>materialText(x.content)).join("\n")===materialText(row.content)?u:[]}
function bnccSuggestion(a,row){
 if(row?.referenceOrigin&&(row.referenceOrigin.grade!==a.grade||row.referenceOrigin.subject!==a.subject))return null;
 if(!row||row.kind==="diagnostico"||row.kind==="avaliacao"||row.kind==="revisao"||["avaliacao","revisao","falta","cancelada","substituicao"].includes(row.status))return null;
 const grouped=validCurriculumUnits(row);
 if(grouped.length>1){const matches=grouped.map(u=>bnccSuggestion(a,{...row,...u,curriculumUnits:undefined})).filter(Boolean);if(!matches.length)return null;const pages=[...new Set(matches.map(x=>x.page).filter(Boolean))];return {codes:[...new Set(matches.flatMap(x=>x.codes.split(/[,;]\s*/)))].join(", "),page:pages.length===1?pages[0]:null}}
 const chapter=Number(row.chapter||chapterNumber(row.content));if(!Number.isInteger(chapter)||chapter<1)return null;
 const index=window.ENSPS_BNCC_2027||{},subject=a.subject==="Interpretação"?"Interpretação Textual":a.subject;
 let candidates=(index[a.grade+"|"+subject]||[]).filter(c=>c.chapter===chapter);
 if(a.grade.endsWith("EM")){
  // Combined subjects and collections require title agreement to avoid mixing fronts or editions.
  if(!candidates.length){const prefix=a.grade+"|"+subject+" ";for(const [key,entries] of Object.entries(index))if(key.startsWith(prefix)&&/^\d+$/.test(key.slice(prefix.length)))candidates.push(...entries.filter(c=>c.chapter===chapter))}
  const clean=v=>norm(v).replace(/^(?:cap(?:itulo)?\.?|aula|tema)\s*\d+\s*[-–—:.]?\s*/,"").replace(/^modulo\s*\d+\s*[-–—:.]?\s*/,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const title=clean(catalogTitle(row.content));
  candidates=candidates.filter(c=>{const t=clean(c.topic||"");const main=clean(String(c.topic||"").split(" – ")[0]);return !!title&&!!t&&(title===t||title===main||(main.length>=12&&(title.startsWith(main+" ")||main.startsWith(title+" ")&&title.length>=12))||(t.length>=12&&title.startsWith(t+" ")))})
 }
 if(candidates.length!==1)return null;
 return candidates[0]
}
function bnccValue(a,row){return Object.prototype.hasOwnProperty.call(row,"bncc")?String(row.bncc||""):bnccSuggestion(a,row)?.codes||""}
// EF: referências pedagógicas sugeridas a partir das competências de área do Programa SAS (pp. 12–13).
// EM: número da competência de área indicado nos códigos EM13LGG/MAT/CNT/CHS.
function competencySuggestion(a,row){
 const codes=bnccValue(a,row);if(!codes)return "";
 if(a.grade.endsWith("EM")){
  const names={LGG:"Linguagens",MAT:"Matemática",CNT:"Ciências da Natureza",CHS:"Ciências Humanas e Sociais Aplicadas"},out=new Set();
  for(const m of codes.matchAll(/\bEM13(LGG|MAT|CNT|CHS)([1-7])\d{2}\b/g))out.add(names[m[1]]+" · competência específica "+m[2]);
  return [...out].join("; ")
 }
 const sub=norm(a.subject),topic=norm(row.content);
 if(sub==="matematica")return "Matemática · CE 2: raciocínio lógico e investigação (sugestão)";
 if(["gramatica","lpt","ingles","lingua inglesa"].includes(sub))return "Linguagens · CE 1: compreender as linguagens como construção humana e cultural (sugestão)";
 if(["ciencias","biologia","fisica","quimica"].includes(sub))return "Ciências da Natureza · CE 2: conceitos científicos e investigação (sugestão)";
 if(sub==="geografia"){
  if(/mapa|cartogra|orienta|localiza|representa|universo|terra|escala|espac/.test(topic))return "Ciências Humanas · CE 7: raciocínio espaço-temporal (sugestão)";
  return "Ciências Humanas · CE 3: relações entre sociedade e natureza (sugestão)"
 }
 if(sub==="historia")return "Ciências Humanas · CE 5: comparação de acontecimentos no tempo e no espaço (sugestão)";
 return ""
}
function competencyValue(a,row){return Object.prototype.hasOwnProperty.call(row,"competencies")?String(row.competencies||""):competencySuggestion(a,row)}
function outlineMode(value){return ["number","name","full"].includes(value)?value:"full"}
function stripTopicTitle(value,label){
 let text=cleanChapterTitle(value);
 if(!text||!label)return text;
 // Strip only an exact title prefix, not occurrences inside a distinct subtopic.
 while(text){
  if(norm(text.trim())===norm(label.trim()))return "";
  const parts=text.split(/\s+[–—-]\s+|\s*:\s*|\s*·\s*/);
  let prefix="",removed=false;
  for(let i=0;i<parts.length-1;i++){
   // A chapter title may itself contain punctuation; compare the actual prefix.
   const candidates=[...text.matchAll(/\s+[–—-]\s+|\s*:\s*|\s*·\s*/g)];
   const sep=candidates[i];if(!sep)break;
   prefix=text.slice(0,sep.index).trim();
   if(norm(prefix)===norm(label.trim())){text=text.slice(sep.index+sep[0].length).trim();removed=true;break}
  }
  if(!removed)break
 }
 return text.replace(/^[\s;:–—-]+|[\s;]+$/g,"").trim()
}
function chapterLabel(a,n,chapter,selected,mode="full"){
 const front=selected[0]?.front||curriculumFront(selected[0]?.content),prefix=(front?front+" · ":"")+(a.grade==="3º EM"?"Aula ":"Cap. ")+chapter;
 if(outlineMode(mode)==="number")return prefix;
 const units=sourceRows(a,n).filter(u=>String(u.chapter)===String(chapter));
 const item=stageCatalog(a,n).find(c=>chapterNumber(c.title)===Number(chapter)&&(!front||norm(c.front||curriculumFront(c.title))===norm(front)));
 const official=a.grade==="6º EF"&&n===1?titles6[a.subject]?.[Number(chapter)-1]:"";
 const label=official||cleanChapterTitle(item?.title||"")||cleanChapterTitle(units[0]?.content||"")||cleanChapterTitle(selected[0]?.content||"");
 const name=prefix+(label?" – "+label:"");
 if(outlineMode(mode)==="name")return name;
 const seen=new Set(),topics=[];
 for(const r of selected){const topic=stripTopicTitle(r.content,label),key=norm(topic).replace(/\s+/g," ").trim();if(key&&!seen.has(key)){seen.add(key);topics.push(topic)}}
 return name+(topics.length?" ("+topics.join("; ")+")":"")
}
function outlineContent(value,a,n,kind,exams=examDates(a,n)){
 const text=String(value??"");
 const prefix=(exams[kind]||[]).map(e=>formatDate(e.date)+(e.week?" (semana)":"")).join(" e ");
 // Remove only the previously generated date prefix, preserving teacher-entered content and dates elsewhere.
 if(prefix&&text.startsWith(prefix+" · "))return text.slice(prefix.length+3);
 return text
}
function suggestOutline(a,n,rows,kind,exams=examDates(a,n),mode="full"){
 const entries=exams[kind];
 if(!entries.length)return kind==="partial"&&n===4&&a.grade!=="3º EM"?"Feira Científica (substitui a parcial).":"Sem avaliação específica identificada no calendário.";
 if(/paradid/i.test(a.subject)&&!rows.some(r=>r.chapter))return "Livro paradidático da etapa — leitura e interpretação (título e páginas após definição da coordenação).";
 const date=entries[0].date,cut=new Date(date+"T12:00:00Z");cut.setUTCDate(cut.getUTCDate()-14);const limit=cut.toISOString().slice(0,10);
 const active=rows.filter(r=>r.chapter&&r.kind!=="diagnostico"&&!["avaliacao","revisao","falta","cancelada","substituicao"].includes(r.status)&&r.date<date&&r.content&&!/^Aula alterada|Planejamento docente pendente/i.test(r.content)).flatMap(r=>validCurriculumUnits(r).length?validCurriculumUnits(r).map(u=>({...r,...u,curriculumUnits:undefined})): [r]);
 const previous=kind==="final"&&exams.partial.length&&!(a.grade==="3º EM"&&n===4)?exams.partial[0].date:null;
 const available=active.filter(r=>!previous||r.date>previous);
 let selected=available.filter(r=>r.date<=limit);
 // Beginning-of-year exception: the content delivery deadline can precede the first SAS lesson.
 const early=n===1&&kind==="partial"&&limit<"2027-01-25";
 if(early)selected=available;
 // For a partial whose deadline precedes the stage, use prior-stage revision, not new content after the deadline.
 let prior=false;
 if(!selected.length&&kind==="partial"&&n>1){
  const previousPlan=generate(a,n-1,cfgDefault,true);
  const eligible=previousPlan.rows.filter(r=>r.chapter&&r.kind==="conteudo"&&r.date<=limit&&r.content).flatMap(r=>validCurriculumUnits(r).length?validCurriculumUnits(r).map(u=>({...r,...u,curriculumUnits:undefined})): [r]);
  // Last planned chapter(s) per front, with actual subtopics in the eligible encounters.
  const latestByFront=new Map();
  for(const row of eligible)latestByFront.set(row.front||curriculumFront(row.content),String(row.chapter));
  selected=eligible.filter(row=>latestByFront.get(row.front||curriculumFront(row.content))===String(row.chapter));
  prior=selected.length>0;
 }
 const cumulative=kind==="final"&&!selected.length&&active.some(r=>r.date<=limit);
 if(cumulative)selected=active.filter(r=>r.date<=limit);
 // Do not fabricate content for an evaluation with no eligible instructional meeting.
 const grouped=new Map();for(const row of selected){const key=(row.front||curriculumFront(row.content))+"|"+row.chapter;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row)}
 const caps=[...grouped.values()].map(rs=>chapterLabel(a,prior?n-1:n,rs[0].chapter,rs,mode));
 if(!caps.length){if(early)return "Avaliação inicial — conhecimentos prévios"+(norm(a.subject)==="redacao"?" e produção textual diagnóstica":norm(a.subject)==="lpt"?" e leitura/interpretação":"")+". Sem capítulo novo previsto antes da prova.";return "Sem conteúdo elegível antes de "+formatDate(limit)+". Conferir cronograma e roteiro com a coordenação."}
 const result=caps.join(";\n");
 return (prior?"Retomada prevista da etapa anterior · confirmar conteúdo ministrado:\n":cumulative?"Retomada dos conteúdos já previstos:\n":"")+result+(early?"\nAvaliação inicial · confirmar extensão.":"")
}
// Keep annual books in order; never use proportional jumps across chapter numbers.
function chapterNumber(title){const m=String(title||"").match(/\b(?:Cap(?:ítulo)?\.?|Aula|Módulo)\s*(\d+)(?=\s|[.·:–—-]|$)/i);return m?Number(m[1]):null}
function catalogTitle(title){return String(title||"").replace(/^.*?·\s*(?=(?:Cap(?:ítulo)?\.?|Aula|Módulo)\s*\d+)/i,"")}
const EM_STAGE_CHAPTERS=[[1,7],[8,14],[15,19],[20,24]];
const THIRD_END="2027-10-29",THIRD_REVIEW_END="2027-11-19";
const THIRD_PREFERRED={1:[8,9,8,2],2:[8,9,8,2],3:[8,8,8,3],4:[8,9,7,3],5:[8,8,7,4]};
function thirdAllocation(a,units){
 const slots=a.slots||[],weekly=slots.reduce((sum,x)=>sum+x.periods,0),size=units.length;
 const weight=[0,1,2,3].map(i=>weekly?slots.reduce((sum,x)=>sum+(THIRD_PREFERRED[x.day]?.[i]||0)*x.periods,0)/weekly/27*size:[8,9,7,3][i]/27*size);
 const cap=calendar?[1,2,3,4].map(n=>scheduleRows(a,n).filter(r=>r.kind==="conteudo"&&r.date<=THIRD_END).reduce((sum,r)=>sum+r.periods,0)):[size,size,size,size];
 const desired=weight.map(Math.floor);let remainder=size-desired.reduce((p,q)=>p+q,0);
 const order=[0,1,2,3].sort((i,j)=>(weight[j]-desired[j])-(weight[i]-desired[i])||i-j);
 for(let i=0;remainder>0;i++,remainder--)desired[order[i%4]]++;
 const count=desired.map((v,i)=>Math.min(v,cap[i]));
 // Recover deficits in earlier stages first so the sequence ends before November.
 let left=size-count.reduce((p,q)=>p+q,0);
 for(let i=0;i<4&&left>0;i++){const add=Math.min(left,cap[i]-count[i]);count[i]+=add;left-=add}
 return {count,cap,unallocated:left}
}
function thirdUnits(a){return emCatalog(a).filter(c=>chapterNumber(c.title)!==null)}
function thirdStageSlice(a,n){const units=thirdUnits(a),allocation=thirdAllocation(a,units),start=allocation.count.slice(0,n-1).reduce((p,q)=>p+q,0);return {units:units.slice(start,start+allocation.count[n-1]),allocation,all:units}}

function curriculumFront(title){const m=String(title||"").match(/^(.+?)\s*·\s*(?=(?:Cap(?:ítulo)?\.?|Aula|Módulo)\s*\d+)/i);return m?m[1].trim():""}
function curriculumGroups(a){
 const index=window.ENSPS_EM_CURRICULUM_2027||{},key=a.grade+"|"+(a.subject==="Interpretação"?"Interpretação Textual":a.subject);
 if(index[key]?.length)return [[a.subject,index[key]]];
 return Object.entries(index).filter(([k])=>k.startsWith(key+" ")&&/^\d+$/.test(k.slice(key.length+1))).map(([k,v])=>[k.slice(a.grade.length+1),v]).sort((x,y)=>x[0].localeCompare(y[0],"pt-BR",{numeric:true}))
}
function emCatalog(a){
 const original=a.annualCatalog||a.catalog||[],groups=curriculumGroups(a);
 if(!groups.length)return original;
 const multi=groups.length>1;
 const clean=v=>norm(catalogTitle(v)).replace(/^(?:cap(?:itulo)?\.?|aula|modulo)\s*\d+\s*[-–—:.]?\s*/i,"").replace(/\s+/g," ").trim();
 const out=[];
 for(const [front,entries] of groups){
  for(const c of entries){
   const title=(multi?front+" · ":"")+(a.grade==="3º EM"?"Aula ":"Cap. ")+c.chapter+" – "+c.topic;
   const matched=original.find(x=>chapterNumber(x.title)===c.chapter&&(!multi||norm(curriculumFront(x.title))===norm(front))&&clean(x.title)===clean(c.topic));
   const stage=EM_STAGE_CHAPTERS.findIndex(([lo,hi])=>c.chapter>=lo&&c.chapter<=hi)+1;
   out.push({stage,title,front:multi?front:"",book:matched?.book||bookLabel(c.book),pages:matched?.pages||"",activities:matched?.activities||"",notes:matched?.notes||"Programa SAS: p. "+c.page+" (referência curricular, não página do livro).",programPage:c.page})
  }
 }
 // Interleave fronts by number, maintaining the sequence within each front.
 out.sort((x,y)=>chapterNumber(x.title)-chapterNumber(y.title)||x.front.localeCompare(y.front,"pt-BR",{numeric:true}));
 return out
}
function bookLabel(b){return /^L\d+$/.test(b||"")?"Livro "+b.slice(1):b==="LU"?"Livro único":b==="Suplementar"?"Material suplementar":b||"Livro SAS"}
function uniqueActivities(...values){return [...new Set(values.flatMap(v=>String(v||"").split(/;\s*/)).map(x=>x.trim()).filter(Boolean))].join("; ").slice(0,1500)}
function efCatalog(a){
 const source=window.ENSPS_EF_CURRICULUM_2027?.[a.grade+"|"+a.subject],original=a.annualCatalog||a.catalog||[];
 if(!source?.length)return original;
 const result=source.map(c=>{
  const match=original.find(x=>chapterNumber(x.title)===c.chapter&&!curriculumFront(x.title));
  const title=c.title||match&&cleanChapterTitle(match.title)||c.topic.split(" — ").at(-1).split(";").slice(0,3).join("; ");
  const stage=c.chapter<=5?1:c.chapter<=10?2:c.chapter<=13?3:4;
  return {stage,title:"Cap. "+c.chapter+" – "+title,front:"",book:bookLabel(c.book),pages:c.pages||match?.pages||"",activities:uniqueActivities(c.activities,match?.activities),notes:[c.notes,match?.notes,"Programa SAS: p. "+c.page+" (referência curricular, não página do livro).",!c.title&&!match?"Tema conforme objetos de conhecimento; título editorial a confirmar.":""].filter(Boolean).join(" · ").slice(0,1000),curriculumTopic:c.topic,programPage:c.page}
 });
 return [...result,...original.filter(c=>chapterNumber(c.title)===null||!source.some(u=>u.chapter===chapterNumber(c.title)))]
}
function baseStageCatalog(a,n){
 if(!a.grade.endsWith("EM"))return efCatalog(a).filter(c=>c.stage===n);
 if(a.grade==="3º EM"){const {units}=thirdStageSlice(a,n),extras=(a.annualCatalog||a.catalog||[]).filter(x=>chapterNumber(x.title)===null&&x.stage===n);return [...units.map(x=>({...x,stage:n})),...extras]}
 const [lo,hi]=EM_STAGE_CHAPTERS[n-1],all=emCatalog(a);
 const numbered=all.filter(x=>{const c=chapterNumber(x.title);return c!==null&&c>=lo&&c<=hi});
 // Preserve non-numbered supplementary material already assigned to the stage.
 const extras=(a.annualCatalog||a.catalog||[]).filter(x=>chapterNumber(x.title)===null&&x.stage===n);
 return [...numbered.map(x=>({...x,stage:n})),...extras];
}
function stageCatalog(a,n){
 const hidden=new Set(a.excludeChapterKeys||[]);
 return mergedStageCatalog(a,n).filter(c=>!hidden.has(chapterKey(c)))
}
function mergedStageCatalog(a,n){
 const overrides=a.stageOverrides||{},base=baseStageCatalog(a,n);
 if(!Object.keys(overrides).length)return base;
 const all=[1,2,3,4].flatMap(k=>baseStageCatalog(a,k));
 const key=c=>norm(c.front||curriculumFront(c.title))+"|"+String(chapterNumber(c.title)||c.title);
 const present=new Set(Object.values(overrides).flatMap(v=>Array.isArray(v)?v:[]).map(key));
 if(!Array.isArray(overrides[n]))return base.filter(c=>!present.has(key(c)));
 const existing=overrides[n].map(c=>{const ref=all.find(x=>key(x)===key(c));return ref?{...ref,...c,pages:ref.pages||c.pages,activities:uniqueActivities(ref.activities,c.activities),curriculumTopic:ref.curriculumTopic,programPage:ref.programPage}:c});
 return [...existing,...base.filter(c=>!present.has(key(c)))];
}
function emOverflow(a,n){
 if(n!==4||!a.grade.endsWith("EM"))return [];
 if(a.grade==="3º EM"){const {all,allocation}=thirdStageSlice(a,n),assigned=allocation.count.reduce((p,q)=>p+q,0);return all.slice(assigned).map(c=>({content:c.title,method:"",classwork:"",homework:"",notes:"Sem tempo letivo até 29/10; antecipar ou programar aula complementar."}))}
 return emCatalog(a).filter(c=>chapterNumber(c.title)>24).map(c=>({content:c.title,method:"",classwork:"",homework:"",notes:"Conteúdo adicional após o capítulo 24; distribuição a definir pela coordenação."}))
}
function scheduleRows(a,n){
 const [start,end]=ranges[n-1],rows=[],exams=examDates(a,n,calendar,true);
 for(let d=new Date(start+"T12:00:00Z");d.toISOString().slice(0,10)<=end;d.setUTCDate(d.getUTCDate()+1)){
  const date=d.toISOString().slice(0,10),events=calendar?.events?.[date]||[];
  if(events.some(e=>["holiday","non-school-day"].includes(e.color)||/2ª Chamada|Final \dª Etapa|Organização dos estandes \(manhã\)|Feira Científica \(manhã e tarde\)/i.test(e.text)))continue;
  for(const slot of a.slots.filter(s=>s.day===d.getUTCDay())){
   const intro=n===1&&date<"2027-01-25",event=noteFor(date);
   const row={date,start:slot.start,end:slot.end,periods:slot.periods,content:intro?"Acolhimento e diagnóstico":"",method:intro?"Diagnóstico e discussão":"",classwork:intro?"Sondagem no caderno; registrar dificuldades.":"",homework:intro?"Retomada dos conhecimentos prévios.":"",notes:event?"Calendário: "+event+" · conferir disponibilidade.":"",status:"prevista",generated:true,kind:intro?"diagnostico":"conteudo",chapter:"",manual:false};
   if(!intro){const exam=[...exams.partial,...exams.final].find(e=>e.date===date||e.week&&date>=e.date&&(+new Date(date)-+new Date(e.date))/86400000<5);
    if(exam){row.kind="avaliacao";row.status="avaliacao";row.content=exam.text;row.notes=add(row.notes,"Conferir horário da avaliação.")}
    else if(a.grade==="3º EM"&&events.some(e=>/Simulado UECE.*3º EM/i.test(e.text))){row.kind="avaliacao";row.status="avaliacao";row.content="Simulado UECE – Recuperação paralela"}
    else if(a.grade==="3º EM"&&date>THIRD_END){row.kind="revisao";row.status="revisao";row.content=date<=THIRD_REVIEW_END?"Revisão ENEM e correção dos conteúdos da 4ª etapa":"Revisão e consolidação final";row.method="Resolução e correção comentada";row.classwork="Corrigir atividades da 4ª etapa e resolver questões de provas anteriores.";row.homework="Refazer questões com dificuldade."}
    else if(events.some(e=>/Av\. |Simulado/.test(e.text)))row.notes=add(row.notes,"Conferir disponibilidade.")
   }
   rows.push(row)
  }
 }
 return rows
}
function pageInterval(value){const m=String(value||"").trim().match(/^(?:p(?:ág)?\.?\s*)?(\d+)(?:\s*[-–—]\s*(\d+))?$/i);if(!m)return null;const first=+m[1],last=+(m[2]||m[1]);return first>0&&last>=first&&last-first<1000?[first,last]:null}
function pageLabel(a,b){return "Pág. "+a+(b>a?"–"+b:"")}
function allocateChapterRows(units,normal,weight){
 const groups=units.map(c=>({c,rows:[],load:pageInterval(c.pages)?pageInterval(c.pages)[1]-pageInterval(c.pages)[0]+1:0}));
 const known=groups.filter(g=>g.load),typical=known.length?known.reduce((sum,g)=>sum+g.load,0)/known.length:1;
 for(const g of groups)if(!g.load)g.load=typical;
 let index=0;
 for(let i=0;i<groups.length&&index<normal.length;i++){
  const g=groups[i],left=groups.length-i-1,remaining=normal.length-index;
  const max=Math.max(1,remaining-left),sum=groups.slice(i).reduce((t,v)=>t+v.load,0);
  const cap=normal.slice(index).reduce((t,v)=>t+weight(v),0),target=cap*g.load/sum;
  let used=0;
  while(g.rows.length<max&&index<normal.length){
   const row=normal[index],w=weight(row);
   if(g.rows.length&&Math.abs(used-target)<=Math.abs(used+w-target))break;
   g.rows.push(row);index++;used+=w;
  }
  if(i===groups.length-1)while(index<normal.length)g.rows.push(normal[index++]);
 }
 return groups
}
function distributePages(group,weight){
 const {c,rows}=group,range=pageInterval(c.pages);if(!range||!rows.length)return;
 const total=rows.reduce((t,r)=>t+weight(r),0),count=range[1]-range[0]+1;
 let pos=0,used=0;
 for(const row of rows){
  used+=weight(row);const next=Math.min(count,Math.round(used*count/total));
  row.classwork=next>pos?bookLabel(c.book)+" · "+pageLabel(range[0]+pos,range[0]+next-1):"Atividade no caderno · revisão do capítulo";
  pos=next;
 }
}
function verifiedPageOnly(value){
 const v=String(value||""),refs=[...v.matchAll(/\b(?:LA|AS|Livro do Aluno|Livro SAS|Atividades suplementares)\s*(?:·\s*)?(?:pp?|pág(?:s)?)\.?\s*(\d+(?:\s*[-–—]\s*\d+)?)/gi)];
 return [...new Set(refs.map(m=>(/^(AS|Atividades suplementares)/i.test(m[0])?"Atividades suplementares":"Livro SAS")+" · Pág. "+m[1]))].join("; ")
}
function activityReferences(c){
 const groups={proposed:[],classwork:[]};
 let type="";
 for(const piece of String(c?.activities||"").split(/;\s*|\n+/)){
  const parts=piece.split(/(?=\b(?:Atividades\s+propostas|Propostas|Agora|Check)\b)/i);
  for(const part of parts){if(!part.trim())continue;
   if(/^\s*(?:atividades\s+)?propostas\b/i.test(part))type="proposed";
   else if(/^\s*(?:agora|check)\b/i.test(part))type="classwork";
   else if(/^\s*(?:atividades|exercicios|questoes)\b/i.test(norm(part)))type="";
   if(!type)continue;
   const label=type==="proposed"?"Atividades propostas":/check/i.test(part)?"Check":"Agora";
   for(const m of part.matchAll(/\b(?:p(?:p|ag|ág|ágs)?\.?\s*)(\d+)(?:\s*[-–—]\s*(\d+))?/gi)){
    const lo=+m[1],hi=+(m[2]||m[1]);if(lo<1||hi<lo||hi-lo>200)continue;
    groups[type].push({label,lo,hi,startOnly:/a partir/i.test(part)})
   }
  }
 }
 return groups
}
function compactPages(pages){const ranges=[];for(const p of pages){const last=ranges.at(-1);if(last&&p===last[1]+1)last[1]=p;else ranges.push([p,p])}return ranges.map(([lo,hi])=>pageLabel(lo,hi)).join("; ")}
function proposedHome(c){const p=activityReferences(c).proposed;return bookLabel(c.book)+" · Atividades propostas"+(p.length?" · "+p.map(x=>(x.startOnly?"a partir da ":"")+pageLabel(x.lo,x.hi)).join("; "):" (páginas a conferir)")}
function distributeEMActivities(a,rows,cat){
 if(!a.grade.endsWith("EM")||/educacao fisica|projeto de vida|paradid/.test(norm(a.subject)))return;
 for(const c of cat.filter(x=>chapterNumber(x.title)!==null)){
  const num=String(chapterNumber(c.title)),front=norm(c.front||curriculumFront(c.title));
  const assigned=rows.filter(r=>r.kind==="conteudo"&&(validCurriculumUnits(r).length?validCurriculumUnits(r).some(u=>String(u.chapter)===num&&norm(u.front)===front):String(r.chapter)===num&&norm(r.front)===front));
  if(!assigned.length)continue;
  const refs=activityReferences(c),ap=refs.proposed,cl=refs.classwork;
  const blocks=[...new Set(ap.filter(x=>!x.startOnly).flatMap(x=>Array.from({length:x.hi-x.lo+1},(_,i)=>x.lo+i)))].sort((x,y)=>x-y);
  const startOnly=ap.filter(x=>x.startOnly),interval=pageInterval(c.pages),excluded=new Set(blocks);
  const reading=interval?Array.from({length:interval[1]-interval[0]+1},(_,i)=>interval[0]+i).filter(p=>!excluded.has(p)&&!startOnly.some(x=>p>=x.lo)):[];
  const total=assigned.reduce((v,r)=>v+Math.max(1,r.periods-(r.reviewPeriods||0)),0);
  let progress=0,pos=0,readingPos=0;
  for(const row of assigned){
   const grouped=validCurriculumUnits(row).length>1;
   const weight=Math.max(1,row.periods-(row.reviewPeriods||0));progress+=weight;
   const next=Math.round(blocks.length*progress/total),slice=blocks.slice(pos,next);pos=next;
   const compact=compactPages(slice),readingNext=Math.round(reading.length*progress/total),readingSlice=reading.slice(readingPos,readingNext);readingPos=readingNext;
   let home=compact?bookLabel(c.book)+" · Atividades propostas · "+compact:startOnly.length?bookLabel(c.book)+" · Atividades propostas · "+startOnly.map(x=>"a partir da "+pageLabel(x.lo,x.hi)).join("; "):blocks.length?"Atividade no caderno":"Livro SAS · Atividades propostas do capítulo (páginas a conferir)";
   if(/redacao|praticas de producao textual/.test(norm(a.subject))&&!ap.length)home="Produção textual no caderno";
   if(grouped){if(!row.emHomeworkParts)row.emHomeworkParts=[];row.emHomeworkParts.push(c.title+" · "+home)}
   else row.homework=home;
   if(!grouped&&(interval&&ap.length||cl.length)){
    const index=assigned.indexOf(row),selected=cl.filter((_,i)=>Math.min(assigned.length-1,Math.floor(i*assigned.length/cl.length))===index);
    const parts=[];
    if(interval&&ap.length){if(readingSlice.length)parts.push(compactPages(readingSlice))}
    else if(interval)parts.push(row.classwork.replace(/^.*? · /,""));
    if(selected.length)parts.push(...selected.map(x=>x.label+" · "+pageLabel(x.lo,x.hi)));
    row.classwork=parts.length?bookLabel(c.book)+" · "+parts.join("; "):"Atividade no caderno"
   }
  }
 }
 for(const row of rows){if(row.emHomeworkParts){row.homework=row.emHomeworkParts.join("\n");delete row.emHomeworkParts}}
}
function generate(a,n,settings=cfgDefault,skipOutlines=false){
 const rows=scheduleRows(a,n),exams=examDates(a,n),cat=stageCatalog(a,n),source=sourceRows(a,n);
 const third=a.grade==="3º EM",thirdRequired=third?cat.filter(c=>chapterNumber(c.title)!==null).length:0;
 const reviewAlerts=[];
 for(const exam of [...exams.partial,...exams.final]){
  let left=settings.review;
  const options=rows.filter(r=>r.kind==="conteudo"&&r.date<exam.date&&(+new Date(exam.date)-+new Date(r.date))/86400000<=7).reverse();
  for(const r of options){if(left<=0)break;const early=n===1&&exams.partial.some(e=>e.date===exam.date)&&exam.date<"2027-02-08";const before=rows.filter(x=>x.kind==="conteudo"&&x.date<exam.date).reduce((sum,x)=>sum+x.periods-(x.reviewPeriods||0),0);const spare=third?Math.max(0,rows.filter(x=>x.kind==="conteudo").reduce((sum,x)=>sum+x.periods-(x.reviewPeriods||0),0)-thirdRequired):r.periods;const use=Math.min(left,r.periods-(r.reviewPeriods||0),early?Math.max(0,before-1):r.periods,spare);if(!use)continue;r.reviewPeriods=use;left-=use;
   if(use===r.periods){r.kind="revisao";r.status="revisao";r.content="Revisão para avaliação";r.method="Resolução e correção";r.classwork="Selecionar exercícios já trabalhados.";r.homework="Refazer questões com dificuldade.";r.notes=add(r.notes,use+" tempo(s) de revisão · "+formatDate(exam.date))}
   else r.notes=add(r.notes,use+" de "+r.periods+" tempo(s) reservado(s) à revisão · "+formatDate(exam.date))
  }
  if(left>0)reviewAlerts.push(formatDate(exam.date)+": "+left+" tempo(s) de revisão não couberam na semana anterior.")
 }
 const normal=rows.filter(r=>r.kind==="conteudo"),weight=r=>r.periods-(r.reviewPeriods||0),total=normal.reduce((sum,r)=>sum+weight(r),0);
 const shared=a.grade.endsWith("EF")&&["LPT","Gramática"].includes(a.subject);let used=0;const pending=[];
 if(a.grade.endsWith("EF")&&cat.some(c=>chapterNumber(c.title)!==null)&&window.ENSPS_EF_CURRICULUM_2027?.[a.grade+"|"+a.subject]){
  const units=cat.filter(c=>chapterNumber(c.title)!==null),groups=allocateChapterRows(units,normal,weight);
  for(const g of groups){
   const {c,rows:assigned}=g,num=chapterNumber(c.title);
   if(!assigned.length){pending.push({content:c.title,method:"",classwork:c.pages?bookLabel(c.book)+" · Pág. "+c.pages:"",homework:"Atividade no caderno",notes:"Conteúdo não alocado; reprogramar."});continue}
   const detailed=source.filter(u=>Number(u.chapter)===num);
   for(let i=0;i<assigned.length;i++){
    const row=assigned[i],unit=detailed.length?detailed[Math.min(detailed.length-1,Math.floor(i*detailed.length/assigned.length))]:null;
    row.chapter=String(num);row.front=c.front||"";
    row.content=c.title+(unit?" — "+unit.content:"");
    row.method=unit?.method||(a.subject==="LPT"?"Leitura, interpretação e discussão orientada":"Exposição dialogada e prática orientada");
    row.classwork=verifiedPageOnly(unit?.classwork)||"Atividade no caderno";
    row.homework=verifiedPageOnly(unit?.homework)||"Atividade no caderno";
    if(!c.pages&&!unit?.classwork)row.notes=add(row.notes,"Paginação do livro a conferir.");
    if(row.reviewPeriods)row.method=add(row.method,"Reservar "+row.reviewPeriods+" tempo(s) à revisão.");
   }
   distributePages(g,weight);
  }
 }else if(source.length){
  // Preserve the source sequence. If time runs out, keep unallocated proposals visible.
  let index=0;
  for(const r of normal){
   const unit=source[index++];
   if(!unit){r.content="Consolidação / continuidade do conteúdo";r.method="Correção, retomada e prática orientada";r.classwork="Revisar atividades já trabalhadas.";r.homework="Refazer itens com dificuldade.";continue}
   Object.assign(r,{chapter:unit.chapter,content:"Cap. "+unit.chapter+" – "+unit.content,method:unit.method,classwork:unit.classwork,homework:unit.homework});
   r.notes=add(r.notes,add(unit.notes,"Referência sugerida · validar."));
   const c=cat.find(x=>new RegExp("^Cap\\.\\s*"+unit.chapter+"(?:\\s|[–—:-])","i").test(x.title));
   if(settings.more&&c?.activities)r.homework=add(r.homework,"Complemento: "+c.activities);
   if(r.reviewPeriods)r.method=add(r.method,"Reservar "+r.reviewPeriods+" tempo(s) à revisão.");
  }
  for(const u of source.slice(index))pending.push({content:"Cap. "+u.chapter+" – "+u.content,method:u.method,classwork:u.classwork,homework:u.homework,notes:u.notes})
 }else if(third&&cat.some(c=>chapterNumber(c.title)!==null)){
  const units=cat.filter(c=>chapterNumber(c.title)!==null),allocated=[];
  let cursor=0;
  const suffix=Array(normal.length+1).fill(0);for(let i=normal.length-1;i>=0;i--)suffix[i]=suffix[i+1]+weight(normal[i]);
  for(let i=0;i<normal.length;i++){
   const row=normal[i],remaining=units.length-cursor,capacity=weight(row);
   // One curricular unit per available period; group units in geminated encounters if needed.
   const count=remaining>0?Math.min(capacity,remaining,Math.max(1,remaining-suffix[i+1],Math.ceil(remaining/(normal.length-i)))):0;
   if(!count){row.kind="revisao";row.status="revisao";row.content="Consolidação e correção de atividades";row.method="Correção comentada e prática";row.classwork="Retomar conteúdos ministrados e resolver questões.";row.homework="Refazer questões com dificuldade.";continue}
   const selected=units.slice(cursor,cursor+count);cursor+=count;allocated.push(...selected);
   row.curriculumUnits=selected.map(c=>({chapter:String(chapterNumber(c.title)),front:c.front||curriculumFront(c.title),content:materialText(c.title)}));
   row.chapter=row.curriculumUnits[0].chapter;row.front=row.curriculumUnits[0].front;
   row.content=row.curriculumUnits.map(c=>c.content).join("\n");
   row.method="Exposição dialogada e prática orientada";
   row.classwork=selected.map(c=>c.pages?c.title+" · "+(c.book||"Livro SAS")+" · Pág. "+c.pages:c.title+" · selecionar atividades do Livro SAS").join("\n");
   row.homework="Atividade no caderno";
   row.notes=add(row.notes,[...new Set(selected.map(c=>c.notes).filter(Boolean))].join("\n"));
   if(row.reviewPeriods)row.method=add(row.method,"Reservar "+row.reviewPeriods+" tempo(s) à revisão.")
  }
  for(const c of units.slice(cursor))pending.push({content:c.title,method:"",classwork:"",homework:"",notes:"Sem encontro disponível nesta etapa; antecipar ou programar aula complementar."});
  if(n===4){
   const titles=allocated.map(c=>materialText(c.title)).join("; ");
   for(const row of rows.filter(r=>r.kind==="revisao"&&r.date>THIRD_END)){
    row.content=row.date<"2027-11-08"?"Correção e revisão dos conteúdos da 4ª etapa":row.date<"2027-11-15"?"Questões do ENEM e correção de exercícios":"Revisão final e correção de dificuldades";
    if(titles)row.notes=add(row.notes,"Retomar: "+titles);
    row.classwork="Correção das atividades dos conteúdos já previstos na 4ª etapa; questões do ENEM.";
    row.homework="Refazer questões com dificuldade.";
   }
  }
 }else if(cat.length){
  const sequence=cat.filter(c=>chapterNumber(c.title)!==null),extras=cat.filter(c=>chapterNumber(c.title)===null);
  const units=sequence.length?sequence:cat;
  let last=-1;
  for(const r of normal){
   const index=Math.min(units.length-1,last+1,Math.floor(used*units.length/Math.max(1,total))),c=units[index];last=index;
   r.chapter=chapterNumber(c.title)!==null?String(chapterNumber(c.title)):"";r.front=c.front||curriculumFront(c.title);
   const front=shared?(a.subject==="Gramática"?" — análise linguística":" — leitura e interpretação"):"";
   r.content=c.title+front;r.method=shared?(a.subject==="Gramática"?"Exposição dialogada e prática guiada":"Leitura, interpretação e discussão orientada"):"Exposição dialogada e prática";
   r.classwork=c.pages?(c.book||"Livro SAS")+" · páginas de referência "+c.pages+(shared?" · seção da frente":" · selecionar itens"):"Atividade no caderno";
   r.homework=/paradid/i.test(a.subject)?(settings.more&&c.activities?"Selecionar "+(r.periods>1?"atividades de fixação e aplicação":"itens de fixação")+" entre: "+c.activities:"Revisar o conteúdo e refazer itens com dificuldade."):"Atividade no caderno";
   r.notes=[r.notes,c.notes,"Distribuição sugerida · validar."].filter(Boolean).join("\n");if(r.reviewPeriods)r.method=add(r.method,"Reservar "+r.reviewPeriods+" tempo(s) à revisão.");used+=weight(r)
  }
  for(const c of units){const assigned=normal.filter(r=>String(r.chapter)===String(chapterNumber(c.title))&&norm(r.front)===norm(c.front||curriculumFront(c.title)));if(chapterNumber(c.title)!==null&&!/paradid/i.test(a.subject))distributePages({c,rows:assigned},weight)}
  for(const c of units.slice(last+1))pending.push({content:c.title,method:"",classwork:c.pages?materialText((c.book||"Livro SAS")+" · Pág. "+c.pages):"",homework:"",notes:"Conteúdo não alocado; reprogramar sem saltar capítulos."});
  if(sequence.length&&extras.length&&last===units.length-1&&normal.length>units.length){
   const r=normal[normal.length-1];r.notes=add(r.notes,"Complementos disponíveis: "+extras.map(x=>x.title).join("; "))
  }
 }else for(const r of normal){r.content="Planejamento docente pendente";r.method="";r.notes=add(r.notes,"Sem referência nesta etapa.")}
 distributeEMActivities(a,rows,cat);
 pending.push(...emOverflow(a,n));
 function outline(kind){return skipOutlines?"":suggestOutline(a,n,rows,kind,exams,outlineMode(settings.outlineMode))}
 for(const r of rows){if(r.kind==="conteudo"&&!/paradid/i.test(a.subject)){if(!r.homework?.trim())r.homework="Atividade no caderno";if(!r.classwork?.trim())r.classwork="Atividade no caderno"}for(const [field] of fields)r[field]=field==="notes"?shortNote(r[field]):materialText(r[field])}
 for(const r of pending){for(const [field] of fields)r[field]=field==="notes"?shortNote(r[field]):materialText(r[field])}
 const partial=outline("partial"),final=outline("final");
 return {outlineMode:outlineMode(settings.outlineMode),partial,final,autoOutlines:{partial,final},rows,settings:{...settings},pendingSuggestions:pending,reviewAlerts,remanejamentos:[]}
}

function chapterKey(c){return norm(c?.front||curriculumFront(c?.title||c?.content))+"|"+String(chapterNumber(c?.title||c?.content)||c?.chapter||"")+"|"+norm(catalogTitle(c?.title||c?.content||""))}
