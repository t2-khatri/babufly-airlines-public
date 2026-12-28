/* Public Pages preview: no network API, no personal data, no payment processing. */
(() => {
 const rates={KTM:315,LHR:295,SIN:390,DXB:250,DEL:290,BKK:365,DOH:255,BRS:190};
 const base=(a,b)=>Math.round((rates[a]+rates[b])/2);
 const makeQuote=(i,n)=>{
  const factor={'Economy':1,'Premium Economy':1.5,'Business':2.8,'First Class':4.5}[i.cabin]||1;
  return Math.round(((base(i.from,i.to)+n*64)*(i.t==='return'?1.8:1)+(i.t==='multi'?base(i.from2,i.to2):0))*(i.pax+i.children*.75+i.infants*.15)*factor*(i.flex==='Flexible'?1.2:1)*(i.promo?.9:1));
 };
 window.BabuAPI={
  async request(path,method='GET',body){
   if(path==='quotes'&&method==='POST'){
    if(body.from===body.to || (body.t==='multi'&&body.from2===body.to2))throw new Error('Choose different departure and arrival airports.');
    const quotes=['BF101','BF202','BF303'].map((flight,n)=>({id:crypto.randomUUID(),flight,time:['08:20','13:45','19:10'][n],arrival:['19:40','01:05 +1','06:30 +1'][n],price:makeQuote(body,n),expiresAt:Date.now()+900000}));
    return {quotes,mode:'static-preview',currency:'GBP'};
   }
   throw new Error('Not available in the public portfolio preview. No data has been submitted or stored.');
  },
  error(el,e){el.textContent=e instanceof Error?e.message:'Something went wrong.';}
 };
})();
