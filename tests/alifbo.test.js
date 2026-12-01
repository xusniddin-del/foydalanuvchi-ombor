const A=require('../assets/js/alifbo.js');
const cases=[["Shukrat","Şukrat"],["o'qituvchi","öqituvçi"],["O'zbekiston","Özbekiston"],["tog'","toğ"],["G'alaba","Ğalaba"],["choy ichdim","çoy içdim"],["CHOY","ÇOY"],["SHAHAR","ŞAHAR"],
["o‘quvchi g‘olib","öquvçi ğolib"],["oʻqish","öqiş"],["Is'hoq","Is’hoq"],["mashhur","maşhur"],["Photoshop","Photoshop"],["ChatGPT","ChatGPT"],["Excel va Word","Excel va Word"],
["https://vectortalim.uz/shop?ch=1","https://vectortalim.uz/shop?ch=1"],["@vector_shop","@vector_shop"],["'Salom' dedi","'Salom' dedi"],["radio'","radio'"],["Kompyuter savodxonligi","Kompyuter savodxonligi"],
["Bolalar o'yin o'ynashdi, choy ichishdi.","Bolalar öyin öynaşdi, çoy içişdi."],["Ishtirokchi","Iştirokçi"],["Öqish","Öqiş"],["o'qishlar","öqişlar"]];
let f=0; for(const [a,b] of cases){const r=A.convert(a); if(r!==b){f++;console.log('FAIL',JSON.stringify(a),'→',JSON.stringify(r),'expected',JSON.stringify(b));}}
console.log(cases.length-f,'/',cases.length);
process.exit(f?1:0);
