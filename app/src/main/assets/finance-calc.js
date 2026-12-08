/* VOXLIVE finance preview. No real payments, balances or payouts. */
(function(root,factory){
  var model=factory();
  if(typeof module==='object' && module.exports)module.exports=model;
  else root.VOXLIVEFinance=model;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  var PACKAGES=[
    {coins:1000,priceTL:99.90},
    {coins:5000,priceTL:449.00},
    {coins:12000,priceTL:999.00},
    {coins:25000,priceTL:1899.00},
    {coins:100000,priceTL:1600.00}
  ];
  function numberIn(value,min,max,label){
    var x=Number(value);
    if(!Number.isFinite(x)||x<min||x>max)throw Error(label+' için geçerli bir değer gir.');
    return x;
  }
  function calculate(options){
    var o=options||{};
    var p=numberIn(o.priceTL,.01,1000000,'Coin fiyatı');
    var qty=numberIn(o.quantity,1,100000,'Adet');
    if(!Number.isInteger(qty))throw Error('Paket adedi tam sayı olmalı.');
    var spent=numberIn(o.spentPct,0,100,'Harcanan coin yüzdesi');
    var vat=numberIn(o.vatPct,0,100,'KDV');
    var payment=numberIn(o.paymentPct,0,100,'Ödeme kesintisi');
    var refunded=numberIn(o.refundsTL,0,100000000,'İade');
    var expenses=numberIn(o.expensesTL,0,100000000,'Gider');
    var publisherPct=numberIn(o.publisherPct,0,100,'Yayıncı payı');
    var agencyPct=numberIn(o.agencyPct,0,100,'Ajans payı');
    var hasAgency=Boolean(o.hasAgency);
    var dealerDiscount=numberIn(o.dealerDiscountPct===undefined?0:o.dealerDiscountPct,0,100,'Bayi indirimi');
    if(publisherPct+agencyPct>100)throw Error('Yayıncı ve ajans yüzdeleri toplamı %100’ü geçemez.');
    var dealerRetail=Math.round(p*100)*qty;
    var gross=Math.round(dealerRetail*(100-dealerDiscount)/100);
    var dealerMargin=dealerRetail-gross;
    var eligible=Math.round(gross*spent/100);
    var refunds=Math.round(refunded*100);
    if(refunds>eligible)throw Error('İadeler, örnek hak edilmiş geliri aşamaz.');
    var paid=eligible-refunds;
    var beforeVat=Math.round(paid/(1+vat/100));
    var vatAmount=paid-beforeVat;
    var paymentFee=Math.round(paid*payment/100);
    var other=Math.round(expenses*100);
    var distributable=Math.max(0,beforeVat-paymentFee-other);
    var publisher=Math.round(distributable*publisherPct/100);
    var agency=hasAgency?Math.round(distributable*agencyPct/100):0;
    var owner=distributable-publisher-agency;
    return {
      grossCents:gross,dealerRetailCents:dealerRetail,dealerWholesaleCents:gross,
      dealerMarginCents:dealerMargin,eligibleCents:eligible,refundCents:refunds,vatCents:vatAmount,
      paymentFeeCents:paymentFee,costCents:other,distributableCents:distributable,
      publisherCents:publisher,agencyCents:agency,ownerCents:owner,
      ownerPct:100-publisherPct-(hasAgency?agencyPct:0)
    };
  }
  return {DEFAULT_PACKAGES:PACKAGES,DEFAULT_SHARES:{publisherPct:30,agencyPct:30,ownerPct:40},calculate:calculate};
});