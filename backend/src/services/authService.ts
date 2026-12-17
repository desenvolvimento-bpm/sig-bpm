import { signToken } from "../lib/jwt.js";
import { compararSenha, hashSenha } from "../lib/senha.js";
import { getPrismaClient } from "../config/prisma.js";
import type { LoginInput } from "../schemas/auth/loginSchema.js";
import { carregarUsuario, type UsuarioAutenticado } from "./acesso/acesso.js";

/** Um hash qualquer, para o login de e-mail inexistente levar o mesmo tempo. */
let ficticio: Promise<string> | null = null;
const hashFicticio = () => (ficticio ??= hashSenha("senha-ficticia-para-o-tempo-de-resposta"));

/**
 * Autenticação por e-mail corporativo e senha, contra os usuários do banco
 * (Passo 22). O login de demonstração herdado do molde saiu: a instalação
 * começa com o usuário inicial da carga (perfil Contábil).
 */

export class RegraAuthError extends Error {
  constructor(
    readonly status: 400 | 401,
    message: string,
  ) {
    super(message);
  }
}

/** O que o frontend recebe do usuário: sem o hash da senha. */
function publico(u: UsuarioAutenticado) {
  return { id: u.sub, nome: u.nome, email: u.email, perfil: u.perfil, permissions: u.permissions, acesso: u.acesso };
}

export const authService = {
  /**
   * O usuário do e-mail e da senha (o login do SIG e o token da Biblioteca de APIs, 24/10/2026); senão, 401. O e-mail
   * inexistente leva o mesmo tempo (o hash fictício), para não revelar quem tem conta.
   */
  async verificarCredenciais(email: string, senha: string): Promise<UsuarioAutenticado> {
    const usuario = await carregarUsuario({ email: email.trim().toLowerCase() });
    if (!usuario) {
      await compararSenha(senha, await hashFicticio());
      throw new RegraAuthError(401, "E-mail ou senha inválidos");
    }
    if (!(await compararSenha(senha, usuario.senhaHash))) throw new RegraAuthError(401, "E-mail ou senha inválidos");
    const { senhaHash: _, ...semHash } = usuario;
    return semHash;
  },

  async login(input: LoginInput) {
    const usuario = await this.verificarCredenciais(input.email, input.password);
    const token = signToken({ sub: usuario.sub, email: usuario.email });
    return { user: await this.me(usuario), token };
  },

  /**
   * O usuário. O número de divergências abertas (o aviso no alto das telas do Fechamento Mensal) saiu em 16/12/2026, com o aviso
   * (pedido do Adão): ele fica na etapa Divergências da barra do mês e na lista das competências.
   */
  async me(usuario: UsuarioAutenticado) {
    return publico(usuario);
  },

  /** Troca da própria senha: exige a senha atual. */
  async trocarSenha(usuarioId: string, atual: string, nova: string) {
    const prisma = getPrismaClient();
    const u = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: { senhaHash: true } });
    if (!(await compararSenha(atual, u.senhaHash))) throw new RegraAuthError(400, "A senha atual não confere.");
    await prisma.usuario.update({ where: { id: usuarioId }, data: { senhaHash: await hashSenha(nova) } });
  },
};
