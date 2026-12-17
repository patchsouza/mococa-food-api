<template>
  <section class="campaigns">
    <header><h2>Cupons</h2><button :disabled="busy" @click="open = !open">{{ open ? 'Fechar' : 'Novo cupom' }}</button></header>
    <form v-if="open" @submit.prevent="create">
      <label>Código<input v-model.trim="draft.code" required maxlength="40" pattern="[A-Za-z0-9_\\-]{3,40}" placeholder="MOCOCA10"></label>
      <label>Tipo<select v-model="draft.discountType"><option value="percentage">Porcentagem</option><option value="fixed">Valor fixo</option></select></label>
      <label>Desconto ({{ draft.discountType === 'percentage' ? '%' : 'R$' }})<input v-model.number="draft.discountValue" required type="number" min="0.01" step="0.01" :max="draft.discountType === 'percentage' ? 100 : undefined"></label>
      <label>Mínimo em produtos (R$)<input v-model.number="draft.minimumSubtotal" type="number" min="0" step="0.01"></label>
      <label>Teto do desconto (R$)<input v-model.number="draft.maximumDiscount" type="number" min="0.01" step="0.01" placeholder="Sem teto"></label>
      <label>Usos totais<input v-model.number="draft.maxRedemptions" type="number" min="1" placeholder="Ilimitados"></label>
      <label>Cidade<input v-model.trim="draft.city" placeholder="Todas"></label>
      <label>IDs das lojas, separados por vírgula<input v-model.trim="draft.stores" placeholder="Todas"></label>
      <label>Início local<input type="datetime-local" v-model="draft.startsAt"></label>
      <label>Fim local<input type="datetime-local" v-model="draft.expiresAt"></label>
      <button :disabled="busy">Criar cupom</button>
    </form>
    <p role="status">{{ message }}</p>
    <p v-if="!busy && !rows.length && !message">Nenhum cupom cadastrado.</p>
    <article v-for="c in rows" :key="c._id">
      <div><strong>{{ c.code }}</strong> · {{ c.discountType === 'percentage' ? c.discountValue + '%' : formatCurrency(c.discountValue) }}
        <small>{{ status(c) }} · {{ c.redemptionCount }} / {{ c.maxRedemptions || '∞' }} usos · {{ c.city || 'Todas as cidades' }}</small>
        <small>Mínimo {{ formatCurrency(c.minimumSubtotal) }} · {{ c.expiresAt ? 'Até ' + new Date(c.expiresAt).toLocaleString('pt-BR') : 'Sem vencimento' }}</small>
      </div>
      <button class="secondary" :disabled="busy" @click="toggle(c)">{{ c.isActive ? 'Pausar' : 'Reativar' }}</button>
    </article>
    <footer><button class="secondary" :disabled="busy || !offset" @click="load(offset-10)">Anterior</button>
      <button class="secondary" :disabled="busy" @click="load(offset)">Atualizar</button>
      <button class="secondary" :disabled="busy || offset+10 >= count" @click="load(offset+10)">Próxima</button></footer>
  </section>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { adminApi } from '../../utils/api'
import { formatCurrency } from '../../utils/formatters'
const rows = ref([]), draft = ref({discountType:'percentage'})
const offset = ref(0), count = ref(0), busy = ref(false), open = ref(false), message = ref('')
function status(c) {
  if (!c.isActive) return 'Pausado'
  if (Date.parse(c.expiresAt) <= Date.now()) return 'Expirado'
  if (Date.parse(c.startsAt) > Date.now()) return 'Agendado'
  return c.redemptionCount >= c.maxRedemptions && c.maxRedemptions ? 'Esgotado' : 'Ativo'
}
async function load(page, action) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (action) await action()
    const data = await adminApi.coupons(page)
    rows.value = data.items
    count.value = data.total
    offset.value = page
    if (action) message.value = 'Alteração salva.'
  } catch (e) { message.value = e.message }
  finally { busy.value = false }
}
function create() {
  const { stores, ...body } = draft.value
  for (const key in body) if (body[key] === '') delete body[key]
  if (stores) {
    body.restaurantIds = stores.split(',').map(id => id.trim())
    if (body.restaurantIds.some(id => !/^[a-f0-9]{24}$/i.test(id))) {
      message.value = 'Confira os IDs das lojas.'
      return
    }
  }
  for (const key of ['startsAt','expiresAt']) if (body[key]) body[key] = new Date(body[key]).toISOString()
  if (body.expiresAt && Date.parse(body.expiresAt) <= (Date.parse(body.startsAt) || Date.now())) {
    message.value = 'O fim deve ser posterior ao início.'
    return
  }
  load(0, async () => {
    await adminApi.createCoupon(body)
    draft.value = {discountType:'percentage'}
    open.value = false
  })
}
function toggle(c) {
  const reason = c.isActive ? window.prompt('Por que deseja pausar este cupom?')?.trim() : 'Reativação'
  if (reason) load(offset.value, () => adminApi.updateCoupon(c._id, { isActive: !c.isActive, reason }))
}
onMounted(() => load(0))
</script>
<style scoped>
.campaigns{margin:20px 0;background:white;color:#202433;border:1px solid #dddfe5;border-radius:18px;padding:20px}
header,article,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
article,footer{border-top:1px solid #ececf0;padding:14px 0;overflow-wrap:anywhere}
form{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));margin:18px 0;align-items:end}
label,small,p{display:block;font-size:13px;line-height:1.65;color:#515866}
input,select,button{border:1px solid #d9dce2;border-radius:9px;font:inherit;background:white;color:inherit;padding:10px}
input,select{width:100%;box-sizing:border-box}
button{background:#bc1930;color:white;font-size:13px;cursor:pointer;font-weight:600}
.secondary{background:white;color:#343747}
button:disabled{opacity:.45;cursor:default}
</style>
