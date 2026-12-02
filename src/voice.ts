export const lines = {
  start: ['私の星煎餅、今日はちゃんと積めるかな？', '落とすよ〜、ほんとに落とすよ〜。'],
  calm: ['おっ、いい焼き色。私の一作目より上手！', '測ってから積む。私、今日はかしこい。', 'そうそう、そーっとね。お茶も淹れよっか。'],
  height: ['た、高いね。私、下は見ないから！', '星ってこんなに近かったっけ……？'],
  wobble: ['わっ、揺れてる！ 私まで揺れてる！', '待って待って、まだお茶こぼしたくない！'],
  collapse: ['私の煎餅人生みたい…', 'あーっ！ 私のおやつが花吹雪に！'],
  record: ['新記録っ！ 私、今の高さメモしとく！', 'やった！ 私の星煎餅、自己ベスト更新！'],
  crack: ['ぱきっ。今の音、私にも聞こえた。', 'ひび一本！ 次はそーっと、ね？'],
  break: ['あっ、私の星がひとくちサイズに……。', 'こなごな！ 私、あとで拾って食べるね。'],
  wind: ['風がくるよ〜。私のため息じゃないよ！', 'ふわっ。ちび星、飛んでかないでね。'],
  idle: ['私、お茶淹れようか？ 積むのはゆっくりでいいよ。', 'あの欠け、私が味見した……かも。'],
} as const

export type Situation = keyof typeof lines

export function makeVoice(output: HTMLElement) {
  const positions: Partial<Record<Situation, number>> = {}
  let previous = ''
  return (situation: Situation) => {
    const choices = lines[situation]
    let index = positions[situation] ?? 0
    if (choices[index] === previous) index = (index + 1) % choices.length
    previous = choices[index]
    positions[situation] = (index + 1) % choices.length
    output.textContent = previous
  }
}
