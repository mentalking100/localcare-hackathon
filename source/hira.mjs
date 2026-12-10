import {spawnSync} from 'node:child_process';

const question='자우당부부한의원 주소가 어디고, 예약 없이 가도 되나요?';
const name='자우당부부한의원';
const catalogUrl='https://www.data.go.kr/data/15001698/openapi.do';
const key=()=>process.env.HIRA_SERVICE_KEY||process.env.DATA_GO_KR_SERVICE_KEY;
const compact=s=>s.normalize('NFC').replace(/\s+/g,'');

export async function lookup(){
  let credential=key()?.trim();
  if(!credential) throw Error('심평원 병원정보서비스 키 입력 필요');
  if(/%[a-f\d]{2}/i.test(credential)) credential=decodeURIComponent(credential);
  const url=new URL('https://apis.data.go.kr/B551182/hospInfoServicev2/getHospBasisList');
  url.search=new URLSearchParams({serviceKey:credential,yadmNm:name,numOfRows:'100',pageNo:'1'}).toString();
  let resp;
  try{resp=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000)});}catch{throw Error('심평원 서버 연결 실패');}
  if(!resp.ok)throw Error('심평원 HTTP '+resp.status);
  const xml=await resp.text();
  // Only selected fields cross the parser boundary. Never log an error body or a request URL.
  const parse=`$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);
  $doc=New-Object System.Xml.XmlDocument; $doc.XmlResolver=$null; $doc.LoadXml([Console]::In.ReadToEnd());
  $rows=@(foreach($i in $doc.SelectNodes('/response/body/items/item')){[ordered]@{name=[string]$i.yadmNm;address=[string]$i.addr;tel=[string]$i.telno}});
  [ordered]@{code=[string]$doc.response.header.resultCode;total=[string]$doc.response.body.totalCount;rows=$rows}|ConvertTo-Json -Depth 3 -Compress`;
  if(/<!DOCTYPE/i.test(xml)) throw Error('심평원 응답 형식 확인 필요');
  const parsed=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',parse],{encoding:'utf8',input:xml,windowsHide:true,timeout:12000,env:{SystemRoot:process.env.SystemRoot, PATH:process.env.PATH,TEMP:process.env.TEMP}});
  if(parsed.status!==0) throw Error('심평원 XML 응답 판독 실패');
  const v=JSON.parse(parsed.stdout.trim().replace(/^\uFEFF/,''));
  if(!['00','0000','0'].includes(v.code)) throw Error('심평원 인증 또는 서비스 응답 오류 (결과 코드 '+(/^\d{1,4}$/.test(v.code)?v.code:'미제공')+')');
  const rows=v.rows.filter(r=>compact(r.name)===compact(name));
  const complete=/^\d+$/.test(v.total)&&Number(v.total)===v.rows.length;
  return {question,http:resp.status,code:v.code,total:v.total,source:catalogUrl,at:new Date().toISOString(),
    status:complete&&rows.length===1&&rows[0].address?'unique':'확인 필요',
    hospital:complete&&rows.length===1&&rows[0].address?rows[0]:null};
}
