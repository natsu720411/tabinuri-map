const form=document.getElementById("trip-budget");
function calculate(){
  const total=form.querySelector("output");
  if(!form.checkValidity()){
    total.textContent="人数は1人以上、金額は0円以上の整数で入力してください。";
    return;
  }
  const [people,shared,personal]=Array.from(form.querySelectorAll("input"),el=>el.valueAsNumber);
  const sum=shared+personal*people;
  const amount=Math.floor(sum/people), extra=sum%people;
  const yen=n=>n.toLocaleString("ja-JP")+"円";
  total.textContent="合計 "+yen(sum)+" ／ "+(extra ? extra+"人が"+yen(amount+1)+"、残りの"+(people-extra)+"人が"+yen(amount) : "1人 "+yen(amount));
}
form.addEventListener("input",calculate);
form.addEventListener("reset",()=>queueMicrotask(calculate));
form.addEventListener("submit",event=>event.preventDefault());
calculate();
