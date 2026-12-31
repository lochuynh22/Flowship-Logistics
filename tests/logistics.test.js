import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';

async function client(t){
 const app=createApp(':memory:');
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 return async(path,body,status=200)=>{
   const res=await fetch('http://127.0.0.1:'+app.address().port+'/api/'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
   assert.equal(res.status,status);
   return res.json();
 };
}
test('COD: chỉ ghi nhận đơn đã giao, không chuyển tắt hoặc thu hai lần',async t=>{
 const api=await client(t);
 const order={recipient:'Ngọc',phone:'0900000001',address:'Hà Nội',driver:'Tùng',cod:420000};
 await api('orders',{...order,cod:-1},400);
 const {ref}=await api('orders',order,201);
 const update='orders/'+ref;
 await api(update,{status:'delivered'},409);
 await api(update,{status:'shipping'});
 assert.equal((await api('ledger')).length,0);
 await api(update,{status:'delivered'});
 await api(update,{status:'delivered'},409);
 const rows=await api('ledger');
 assert.equal(rows.length,1);
 assert.equal(rows[0].reference,ref);
 assert.equal(rows[0].amount,420000);
 const bank='date,reference,amount\n'+rows[0].date+','+ref+',420000';
 const report=await api('reports',{name:'COD',source:'orders',bank},201);
 assert.equal(report.rows[0].status,'matched');
});
test('Đối soát: nhiều gợi ý, sai ngày hoặc sai dấu không thể ghép, ngăn ghép lặp',async t=>{
 const api=await client(t);
 const head='date,reference,amount\n';
 const ledger=head+'2026-12-15,A,10\n2026-12-15,B,10';
 const bank=head+'2026-12-15,X,10\n2026-12-18,Y,10\n2026-12-19,Z,10\n2026-12-15,W,-10';
 const {id}=await api('reports',{name:'Kỳ 1',ledger,bank},201);
 const path='reports/'+id;
 const pair=(left,right,status)=>api(path+'/pairs',{left,right},status);
 await pair('A','Z',409);
 await pair('A','W',409);
 const result=await pair('A','X',200);
 assert.equal(result.rows.filter(x=>x.status==='manual').length,1);
 assert.equal(result.rows[0].bank[0].reference,'X');
 await pair('B','X',409);
 await pair('A','Y',409);
 assert.deepEqual(await api(path),result);
 const next=await api('reports',{name:'Kỳ 2',ledger,bank},201);
 assert.equal(next.rows.length,6);
});
