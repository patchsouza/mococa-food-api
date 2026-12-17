import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { Restaurant } from '../src/models/Restaurant.js'
import { Product } from '../src/models/Product.js'
import { ServiceArea } from '../src/models/ServiceArea.js'
import { Coupon } from '../src/models/Coupon.js'
import { Order } from '../src/models/Order.js'
import { redis, redisPub, redisSub } from '../src/config/redis.js'
import { previewCoupon, createOrder } from '../src/services/order.service.js'
for (const client of [redis,redisPub,redisSub]) client.disconnect()
redisPub.publish = async () => 1
const id = '123456789012345678901234'
const input = { customerId:id, restaurantId:id, items:[{productId:id,quantity:2}], deliveryAddress:{city:'Mococa',state:'SP'}, couponCode:' local10 ' }
let coupon, fee, saved
Restaurant.findById = async () => ({_id:id,isActive:true,isOpen:true,isApproved:true,deliveryFee:fee})
Product.find = async () => [{_id:id,name:'Prato',price:15,isAvailable:true}]
ServiceArea.find = () => ({select:()=>({lean:async()=>[{}]})})
Coupon.findOne = ({code}) => ({lean:async()=> code===coupon.code ? {...coupon} : null})
Coupon.findOneAndUpdate = query => ({select:async()=>{
  assert.equal(String(query._id),id)
  if (coupon.redemptionCount >= coupon.maxRedemptions) return null
  coupon.redemptionCount++
  return coupon
}})
Coupon.updateOne = async () => {coupon.redemptionCount--}
beforeEach(()=>{
  fee=5
  saved=0
  coupon={_id:id,code:'LOCAL10',isActive:true,discountType:'percentage',discountValue:10,redemptionCount:0,maxRedemptions:1}
  Order.prototype.save=async function(){await this.validate();saved++}
})
test('prévia usa preços do servidor sem consumir uso',async()=>{
  const q=await previewCoupon({...input,subtotal:1,discountAmount:99})
  assert.deepEqual(q,{code:'LOCAL10',subtotal:30,deliveryFee:5,discountAmount:3,total:32})
  assert.equal(saved+coupon.redemptionCount,0)
})
test('desconto fixo limitado aos produtos',async()=>{
  Object.assign(coupon,{discountType:'fixed',discountValue:50})
  assert.equal((await previewCoupon(input)).total,5)
  fee=0
  const o=await createOrder(input)
  assert.equal(o.status,'confirmed')
  assert.equal(o.total,0)
})
test('teto e arredondamento',async()=>{
  coupon.discountValue=12.35
  assert.equal((await previewCoupon(input)).discountAmount,3.71)
  coupon.maximumDiscount=2
  assert.equal((await previewCoupon(input)).total,33)
})
for (const [name,rule] of Object.entries({expirado:{expiresAt:new Date(0)},futuro:{startsAt:new Date(Date.now()+600000)},mínimo:{minimumSubtotal:31},cidade:{city:'Campinas'},loja:{restaurantIds:['outra']},pausado:{isActive:false},esgotado:{redemptionCount:1},inexistente:{code:'OUTRO'}}))
  test('bloqueia cupom '+name,async()=>{
    Object.assign(coupon,rule)
    await assert.rejects(previewCoupon(input),{statusCode:400})
    await assert.rejects(createOrder(input),{statusCode:400})
    assert.equal(saved,0)
  })
test('mudança de total não consome uso',async()=>{
  await assert.rejects(createOrder({...input,expectedTotal:31}),{statusCode:409})
  assert.equal(coupon.redemptionCount,0)
})
test('resgata uma vez e registra o valor final',async()=>{
  const order=await createOrder({...input,expectedTotal:32})
  assert.equal(order.coupon.code,'LOCAL10')
  assert.equal(order.total,32)
  await assert.rejects(createOrder(input))
  assert.equal(saved,1)
})
test('falha ao salvar devolve uso',async()=>{
  Order.prototype.save=async()=>{throw Error('falha')}
  await assert.rejects(createOrder(input),/falha/)
  assert.equal(coupon.redemptionCount,0)
})
test('pedido comum permanece sem desconto',async()=>{
  const order=await createOrder({...input,couponCode:undefined})
  assert.equal(order.total,35)
  assert.equal(coupon.redemptionCount,0)
})

import Fastify from 'fastify'
import orderRoutes from '../src/routes/order.routes.js'
test('HTTP da prévia à confirmação com cupom',async t=>{
  const app=Fastify()
  t.after(()=>app.close())
  app.decorate('authorize', roles => async req=>{
    assert.ok(roles.includes('customer'))
    req.user={sub:id}
  })
  app.decorate('authenticate', async ()=>{})
  app.register(orderRoutes,{prefix:'/api'})
  const response=await app.inject({method:'POST',url:'/api/orders/coupon-preview',payload:input})
  assert.equal(response.statusCode,200)
  assert.equal(response.json().total,32)
  assert.equal(saved,0)
  const result=await app.inject({method:'POST',url:'/api/orders',payload:{...input,expectedTotal:32}})
  assert.equal(result.statusCode,201)
  assert.equal(result.json().discountAmount,3)
  assert.equal(result.json().total,32)
  assert.equal(coupon.redemptionCount,1)
})
