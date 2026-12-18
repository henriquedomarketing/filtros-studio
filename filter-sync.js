// A filter keeps its ID when an administrator replaces its image.
// Cache by the actual storage path and intelligent text, not only the ID.
export function filterChanges(previous,next){
  const current=new Map(next.map(f=>[f.id,f]));
  const image=[],preview=[];
  for(const old of previous){
    const fresh=current.get(old.id);
    const changedImage=!fresh||fresh.storage_path!==old.storage_path;
    if(changedImage)image.push(old.id);
    if(changedImage||JSON.stringify(old.smart_template??null)!==JSON.stringify(fresh?.smart_template??null))preview.push(old.id);
  }
  return {image,preview};
}
export function catalogChanged(oldCategories,oldFilters,categories,filters){
  // Only values relevant to the client's library; separate large creative
  // documents are not needed for comparison or for deciding to rerender.
  const cats=rows=>rows.map(c=>[c.id,c.name,c.sort_order]);
  const entries=rows=>rows.map(f=>[f.id,f.category_id,f.name,f.storage_path,f.sort_order,f.active,f.smart_template??null]);
  return JSON.stringify(cats(oldCategories))!==JSON.stringify(cats(categories))||
    JSON.stringify(entries(oldFilters))!==JSON.stringify(entries(filters));
}
