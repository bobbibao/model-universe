/** The first bytes of a PNG, then what makes this picture different from another. */
export const png = (content = ''): Buffer =>
  Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.from(content)]);
