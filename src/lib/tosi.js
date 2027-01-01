export const sections = {top:'Üst',bottom:'Alt',shoes:'Ayakkabı',extra:'Aksesuar'}
export const items = [
 ['top','lilac','Lavanta',125,'#9963d1'],
 ['top','berry','Ahududu',250,'#ce4579'],
 ['bottom','denim','Kot mavisi',90,'#38679a'],
 ['bottom','mint','Nane',110,'#459980'],
 ['shoes','rose','Gül kurusu',150,'#d3758e'],
 ['shoes','sky','Gökyüzü',180,'#429bc5'],
 ['extra','bow','Fiyonk',50,'#e169ac'],
 ['extra','glasses','Gözlük',75,'#573474']
].map(([slot,id,name,price,color])=>({slot,id,name,price,color}))
export function itemState(shop,item){
 if(!shop)return 'loading'
 if(shop.equipped[item.slot]===item.id)return 'wearing'
 if(shop.owned.includes(item.id))return 'owned'
 return shop.balance>=item.price?'buy':'locked'
}
