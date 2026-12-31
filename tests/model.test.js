import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {planeBytes,tissueAt} from '../src/volume.js'
import {initial,setSolo,view} from '../src/state.js'

const file=name=>readFileSync(new URL('../public/models/'+name,import.meta.url))
test('All GLB exports carry the seven colored anatomical meshes',()=>{
  for(const name of ['pearl','cutaway','scan']){
    const bytes=file(name+'.glb')
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    const colors=new Set()
    for(const layer of ['Enamel','Dentin','Cementum','PulpSpace','Artery','Vein','Nerve']){
      const mesh=json.meshes.find(m=>m.name===layer)
      const material=json.materials[mesh.primitives[0].material]
      colors.add(material.pbrMetallicRoughness.baseColorFactor.slice(0,3).join())
    }
    assert.equal(colors.size,7)
    assert.equal(json.nodes.some(n=>n.name.startsWith('Smile_')),name==='pearl')
  }
})
test('Three continuous canals feed the illustrated crown, with four distinct pulp horns',()=>{
  const data=gunzipSync(file('pearl.bin.gz'))
  assert.equal(data.length,384*planeBytes)
  for(let y=-7.12;y<2;y+=.05){
    const t=Math.min(1,Math.max(0,(2.2-y)/9.6))
    const x=2.52+1.93*t+.3*Math.sin(t*4.7)
    const z=1.28-.72*((2.35-y)/9.9)**2
    for(const xyz of [[x,y,0],[-x,y,z],[-x,y,-z]])assert.equal(tissueAt(data,xyz),3,xyz.join())
  }
  for(const x of [-2.4,2.4])for(const z of [-1.6,1.6])assert.equal(tissueAt(data,[x,4.8,z]),3)
  assert.equal(tissueAt(data,[0,4.8,0]),1)
  assert.equal(tissueAt(data,[3,8.6,2]),0)
  assert.equal(tissueAt(data,[0,-5,0]),-1)
})
test('Scan and fiber volumes have the advertised dimensions',()=>{
  for(const [name,size] of [['scan',332*planeBytes],['bundles',288*256*200*3],['pearl-fibers',288*256*200*3]])
    assert.equal(gunzipSync(file(name+'.bin.gz')).length,size)
})
test('Solo restores opacity and does not leak across views',()=>{
  const s=initial()
  const before=s.opacity.slice()
  setSolo(s,4);setSolo(s,5)
  assert.deepEqual(s.opacity,[0,0,0,0,0,1,0])
  setSolo(s,5);assert.deepEqual(s.opacity,before)
  assert.equal(view('section').open,false)
  assert.equal(view('anatomy').open,true)
})
