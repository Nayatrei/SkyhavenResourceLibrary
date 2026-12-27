export const isWeapon=item=>item?.kind==='equipment'||['Common','BanditWeapons'].includes(item?.pack);
export const weaponTypes=[['sword','검·칼'],['axe','도끼'],['spear','창'],['staff','마법 지팡이'],['bow','활·석궁'],['shield','방패'],['blunt','둔기'],['firearm','화승총풍'],['ammo','탄약'],['other','기타']];
const banditTypes={
  '01_Berserker_Greatsword':'sword','02_Axefighter_BattleAxe':'axe','03_Swordsman_ArmingSword':'sword',
  '04_Shieldbearer_RoundShield':'shield','05_Spearfighter_Spear':'spear','06_Archer_RecurveBow':'bow',
  '07_Archer_Arrow':'ammo','08_Crossbowman_Crossbow':'bow','09_Crossbowman_Bolt':'ammo',
  '10_Assassin_TwinDaggers':'sword','11_Macefighter_Mace':'blunt','12_Dualblade_TwinSabers':'sword',
};
export function weaponType(item){
  if(weaponTypes.some(([id])=>id===item.weaponType))return item.weaponType;
  const id=item.identityId||item.id?.replace(/^Common:/,'');
  if(item.pack==='Common')return {SP:'spear',SW:'sword',FG:'firearm'}[id?.slice(0,2)]||'other';
  return banditTypes[item.id]||'other';
}
export const weaponTypeLabel=item=>weaponTypes.find(([id])=>id===weaponType(item))?.[1]||'';
export const legacyWeaponsURL=url=>['Common','BanditWeapons'].includes(new URL(url).searchParams.get('artPack'));
