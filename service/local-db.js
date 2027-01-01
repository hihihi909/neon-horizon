import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

// Small D1 adapter so local multiplayer runs the production rules and queries.
export function localDB(filename=':memory:'){
 const db=new DatabaseSync(filename);
 for(const file of ['0000_rooms','0001_championship','0002_teams','0003_circuits','0004_convoys']){
  db.exec(readFileSync(new URL('./'+file+'.sql',import.meta.url),'utf8'));
 }
 return {
  prepare(sql){
   const stmt=db.prepare(sql);
   let args=[];
   return {
    bind(...values){args=values;return this;},
    first(){return stmt.get(...args);},
    all(){return {results:stmt.all(...args)};},
    run(){return {meta:stmt.run(...args)};}
   };
  },
  batch(operations){
   db.exec('BEGIN');
   try{const results=operations.map(op=>op.run());db.exec('COMMIT');return results;}
   catch(e){db.exec('ROLLBACK');throw e;}
  }
 };
}
