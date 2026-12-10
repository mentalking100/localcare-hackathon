import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {runSearch} from './agent-search.mjs';

const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const name='자우당부부한의원';

export async function retrieve(question, sdkHome, config, catalogFile) {
  const result=await runSearch(question,sdkHome,config);
  const docs=result.documents;
  const catalog=await read(catalogFile);
  const pages=catalog.filter(p=>p.institution===name&&!p.branch);
  if(pages.length!==1)throw Error('공식 페이지 식별 확인 필요');
  const page=pages[0],cfg=await read(config);
  const original=await fs.readFile(path.join(cfg.searchPaths[0],page.id+'.md'),'utf8');
  const registered=[...original.matchAll(/^공식 출처\s+(\S+)/gm)].map(m=>m[1]);
  if(!registered.length||registered.some(u=>u!==page.url))throw Error('공식 FAQ 원문 식별 확인 필요');
  const blocks=[...original.matchAll(/^#### Contact\s*\r?\n((?:\*[^\n]*\r?\n)+)/gm)].map(m=>m[1]);
  const contacts=blocks.flatMap(block=>block.split(/\r?\n/).map(l=>l.replace(/^\*\s*/,'').trim()));
  const addresses=[...new Set(contacts.filter(l=>/(?:로|길)\s+\d/.test(l)))];
  const phones=[...new Set(contacts.filter(l=>/^0[\d-]+$/.test(l)).map(l=>l.replace(/\D/g,'')))];
  const evidence=docs.filter(d=>d.id===page.id).flatMap(d=>[...d.content.matchAll(/^(?:\*\s*)?Q[.:]\s*([^\n]*예약\s*없이[^\n]*)\nA[.:]\s*([^\n]+)/gm)]
    .filter(m=>original.includes(m[0])).map(m=>({rank:d.rank,question:m[1],answer:m[2]})));
  return {question,at:result.startedAt,method:result.method,version:result.version,documents:docs.map(d=>({id:d.id,rank:d.rank,sha256:createHash('sha256').update(d.content).digest('hex')})),
    title:page.institution,url:page.url,addresses,phones,evidence};
}
