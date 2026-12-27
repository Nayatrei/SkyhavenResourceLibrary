// Move only the presentation camera; model transforms and animation stay intact.
export function followRootCamera(camera,target,previous,current){
  const delta=current.clone().sub(previous);
  camera.position.add(delta);target.add(delta);previous.copy(current);
}
