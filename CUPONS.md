# Mococa Food • Cupons

## Atualização
Preserve seu .env e os dados do MongoDB e do Redis. Não execute o seed em produção. Não há dependências adicionais nem migração de dados. Publique a API primeiro. A versão antiga da API não possui a rota de prévia.

Na raiz, com Node.js e npm instalados, configure o ambiente conforme o README e execute

    npm ci
    npm test
    npm start

Em outro terminal, para compilar contra a API local

    cd frontend
    npm ci
    VITE_API_URL=http://localhost:3000 npm run build
    npm run preview

Em produção use a origem HTTPS da sua API sem /api em VITE_API_URL. A pasta frontend/dist incluída foi compilada com o destino Railway já definido em frontend/src/utils/api.js. Sirva o conteúdo de dist com fallback para index.html na rota administrativa. Depois de alterar VITE_API_URL, recompile.

## Conferência
1. Entre em /console-7f3a9c com permissão coupons:write ou * e abra Cupons. Se necessário consulte npm run admin:create no projeto.
2. Crie MOCOCA10 com 10%, mínimo de R$ 20, teto de R$ 5, cidade Mococa e um uso. O exemplo não vem ativado.
3. Entre como cliente, selecione produtos de R$ 30 e frete de R$ 5. Confira o endereço e aplique o código. O total esperado é R$ 32. Remover o código restaura R$ 35. Mudar itens ou endereço exige nova aplicação.
4. Verifique no painel que a prévia não consumiu uso. Confirme a compra e confira o desconto no acompanhamento e na loja. Atualize o painel para ver o resgate. Uma segunda tentativa deve ser recusada.
5. Teste um pedido sem código, um cupom pausado e outro vencido. Confira o Pix em homologação sem movimentar dinheiro real.

## Regras
Um código por pedido. O desconto incide nos produtos, preservando o frete. O limite de usos é global. A API reserva o uso ao criar o pedido e devolve em caso de erro ao salvá-lo. Conforme a regra existente, cancelar depois ou deixar o Pix expirar não devolve o uso. Total zero confirma o pedido diretamente. Horários de cadastro usam o fuso do navegador.

POST /api/orders/coupon-preview exige autenticação de cliente, restaurantId, items com productId e quantity, deliveryAddress e couponCode. Retorna code, subtotal, deliveryFee, discountAmount e total. POST /api/orders aceita couponCode e expectedTotal em reais. O servidor recalcula tudo e recusa divergência com HTTP 409.

Os testes de cupons simulam a persistência, a publicação Redis e a autenticação HTTP. Não validam um provedor Pix externo. Áreas com polígonos continuam exigindo coordenadas na API, que o formulário de endereço original não coleta.
