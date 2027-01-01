"""Vietnamese text as customers type it: with or without marks, composed or not. Rules match the plain form."""

from __future__ import annotations

import re
import unicodedata


def composed(text: str) -> str:
    """Lower case, one form for each accented letter, single spaces."""
    return " ".join(unicodedata.normalize("NFKC", text).lower().split())


def plain(text: str) -> str:
    """`composed`, without marks: "Mật  khẩu" -> "mat khau"."""
    decomposed = unicodedata.normalize("NFKD", composed(text)).replace("đ", "d")
    return "".join(char for char in decomposed if not unicodedata.combining(char))


# What people type for speed. Only forms that mean one thing in a chat with a shop.
_SHORT: dict[str, str] = {
    form: meaning
    for meaning, forms in {
        "không": "ko k kh hok hông hong hk khum hem kg khg hôn",
        "được": "đc dc đk",
        "bao nhiêu": "bn bnhiu bnhiêu bnh",
        "gì": "j",
        "vậy": "v z dzậy zậy dạ",
        "với": "vs",
        "rồi": "r rùi gòi",
        "như thế nào": "ntn",
        "mình": "mk mik mìn",
        "chuyển khoản": "ck",
        "số tài khoản": "stk",
        "số điện thoại": "sdt sđt đt",
        "địa chỉ": "đchi dchi",
        "sản phẩm": "sp",
        "khuyến mãi": "km",
        "nhân viên": "nv",
        "cộng tác viên": "ctv",
        "chủ nhật": "cn",
        "cảm ơn": "tks thanks thank thks",
        "mật khẩu": "password",
        "bây giờ": "bh",
        "quận": "q",
        "giao lưu": "gl",
        "hàng nhái": "fake rep replica",
        "chính hãng": "auth real authentic",
        "miễn phí ship": "freeship",
        "hủy": "huỷ",
        "xóa": "xoá",
        "khóa": "khoá",
        "hóa": "hoá",
    }.items()
    for form in forms.split()
}
# Politeness and address: they say nothing about the question. Whole words, also without marks.
_FILLER_WORDS = """
ạ a ơi oi nha nhé nhá nhe ad admin ah à ha hả hở dạ da vâng ak ạk á ê đi nè hen hén nhen luôn tui tao e cô chú bà zị
giùm dùm giúp hộ cho em anh chị bạn mình minh tôi toi vậy vay thế the shop vừa xin hỏi
"""
_FILLER = frozenset(_FILLER_WORDS.split())


def asked(message: str) -> str:
    """A question without the way it was typed: short forms spelt out, politeness left out. For comparing questions
    only; what was typed stays what the models read."""
    text = composed(message)
    text = re.sub(r"(\w)\1{2,}", r"\1", text)  # "ơiiii"
    text = re.sub(r"\bđc shop\b", "địa chỉ shop", text.replace("free ship", "freeship"))
    text = re.sub(r"\b(quên|quen) (pass|mk)\b", "quên mật khẩu", text)
    text = re.sub(r"(?<!\bbao )\b(nhiêu|nhiu)\b|\bbao nhiu\b", "bao nhiêu", text)
    words = [_SHORT.get(word, word) for word in re.findall(r"[\w/]+", text)]
    # "Đơn của mình" is the customer's own order, "cho mình hỏi" only a way to ask.
    told = [w for i, w in enumerate(words) if w not in _FILLER or (i and words[i - 1] in {"của", "cua"})]
    # A question that is nothing but politeness stays whole.
    text = " ".join(told if len(told) >= 2 else words)
    # "coc bn" is "coc bao nhieu", not half with marks and half without.
    return plain(text) if plain(message) == composed(message) else text
