import{c as l,r as s,P as N,C as w,Q as b,R as M,j as e}from"./model3d-CnlQTKGD.js";import{d as C,q as R}from"./main-LO8m2Pdi.js";import{B as _,e as S,g as A}from"./ProductExperience-DjnY4b1h.js";import{I as P,R as y}from"./refresh-cw-DL57K7jh.js";import"./rotate-ccw-DdTZjFwJ.js";/**
 * @license lucide-react v0.570.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E=[["path",{d:"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5",key:"1u7htd"}],["path",{d:"M15 12h.01",key:"1k8ypt"}],["path",{d:"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1",key:"11xh7x"}],["path",{d:"M9 12h.01",key:"157uk2"}]],z=l("baby",E);/**
 * @license lucide-react v0.570.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const U=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["circle",{cx:"12",cy:"10",r:"3",key:"ilqhr7"}],["path",{d:"M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662",key:"154egf"}]],K=l("circle-user",U);/**
 * @license lucide-react v0.570.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const O=[["path",{d:"M16 3h5v5",key:"1806ms"}],["path",{d:"m21 3-6.75 6.75",key:"pv0uzu"}],["circle",{cx:"10",cy:"14",r:"6",key:"1qwbdc"}]],W=l("mars",O);/**
 * @license lucide-react v0.570.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const q=[["path",{d:"M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z",key:"1wgbhj"}]],I=l("shirt",q);/**
 * @license lucide-react v0.570.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const $=[["path",{d:"M12 15v7",key:"t2xh3l"}],["path",{d:"M9 19h6",key:"456am0"}],["circle",{cx:"12",cy:"9",r:"6",key:"1nw4tq"}]],B=l("venus",$),r={men:W,women:B,kids:z,products:I,users:K,revenue:P},F=()=>{C({title:"Admin overview",noindex:!0});const[o,f]=s.useState({totalMen:0,totalUser:0,totalWomen:0,totalKids:0,totalClothes:0}),[i,d]=s.useState(0),[u,m]=s.useState(""),[g,h]=s.useState(!0),[x,v]=s.useState(""),n=s.useCallback(async()=>{try{v(""),h(!0);const t=await N.get("/admin/overviewdata",w()),a=(t==null?void 0:t.data)||t||{};f({totalMen:Number(a.totalMen)||0,totalWomen:Number(a.totalWomen)||0,totalKids:Number(a.totalKids)||0,totalUser:Number(a.totalUser)||0,totalClothes:Number(a.totalClothes)||0})}catch(t){if(b(t))return;v(t.message||"Could not load dashboard data")}finally{h(!1)}},[]);s.useEffect(()=>{n()},[n]);const c=s.useCallback(async()=>{try{m("");const t=await M();d(Number(t.totalAmount)||0)}catch(t){if(b(t))return;d(null),m(t.message||"Revenue could not be loaded — is the database migrated?")}},[]);s.useEffect(()=>{n(),c()},[n,c]);const p=()=>Promise.all([n(),c()]),k=[{label:"Men Products",value:o.totalMen,icon:r.men},{label:"Women Products",value:o.totalWomen,icon:r.women},{label:"Kids Products",value:o.totalKids,icon:r.kids},{label:"Total Products",value:o.totalClothes,icon:r.products},{label:"Total Users",value:o.totalUser,icon:r.users},{label:"Revenue",value:i===null?"—":R(i),icon:r.revenue}];return e.jsxs("div",{className:"flex flex-col gap-6",children:[e.jsxs("div",{className:"flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between",children:[e.jsxs("div",{children:[e.jsx("span",{className:"text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text",children:"Overview"}),e.jsx("h1",{className:"mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl",children:"Dashboard"}),e.jsx("p",{className:"mt-1 text-sm text-muted",children:"A snapshot of your catalogue, customers and sales."})]}),e.jsxs(_,{variant:"outline",size:"sm",onClick:p,children:[e.jsx(y,{size:15})," Refresh"]})]}),g?e.jsx("div",{className:"flex min-h-60 items-center justify-center text-muted",children:e.jsx(S,{className:"h-8 w-8"})}):x?e.jsxs("div",{className:"rounded-2xl border border-red-500/20 bg-red-500/5 p-6",children:[e.jsx("p",{className:"font-semibold text-red-600 dark:text-red-400",children:x}),e.jsxs("button",{type:"button",onClick:p,className:"mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink",children:[e.jsx(y,{size:15})," Try again"]})]}):e.jsx("div",{className:"grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3",children:k.map(({label:t,value:a,icon:j})=>e.jsxs("div",{children:[e.jsx(A,{label:t,value:a,icon:e.jsx(j,{size:18})}),t==="Revenue"&&u?e.jsx("p",{className:"mt-2 px-1 text-xs text-amber-700",children:u}):null]},t))})]})};export{F as default};
