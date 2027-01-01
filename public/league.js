import {TRACKS} from './tracks.js';
export const modes={open:'Quick race',ranked:'Ranked',weekly:'Weekly cup',teams:'Team race',crews:'Team duel'};
export const teamNames=['Azure','Solar'];
export function weekly(time=Date.now()){
 const period=604800000, monday=345600000;
 const week=Math.floor((time-monday)/period);
 return {week,track:TRACKS[week%TRACKS.length],end:(week+1)*period+monday};
}
export const tiers=['Bronze','Silver','Gold','Platinum','Diamond','Legendary'];
export function rankTitle(points){return tiers[Math.min(5,Math.floor(points/200))];}
export function teamPrize(players,team){
 const finishers=players.filter(p=>p.finish!=null).sort((a,b)=>a.finish-b.finish);
 const totals=teamNames.map(name=>finishers.reduce((sum,p,i)=>sum+(p.team===name?players.length-i:0),0));
 const i=teamNames.indexOf(team),count=players.filter(p=>p.team===team).length;
 const winner=totals[i]>totals[1-i];
 const pool=totals[i]*180+(winner?count*350:0);
 return {winner,totals,pool,share:Math.floor(pool/Math.max(1,count))};
}
