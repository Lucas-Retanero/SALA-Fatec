-- Esquema do Fatec SALA. Rode pelo instalador (php app/instalar.php),
-- que troca {{PK}} pela sintaxe do MySQL ou do SQLite.

CREATE TABLE IF NOT EXISTS usuario (
    id {{PK}},
    nome VARCHAR(80) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    perfil VARCHAR(20) NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    trocar_senha INTEGER NOT NULL DEFAULT 1,
    ramal VARCHAR(20) NOT NULL DEFAULT '',
    ultimo_acesso VARCHAR(19) NOT NULL DEFAULT '',
    criado_em DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS solicitacao (
    id {{PK}},
    nome VARCHAR(80) NOT NULL,
    email VARCHAR(120) NOT NULL,
    mensagem VARCHAR(400) NOT NULL DEFAULT '',
    status VARCHAR(10) NOT NULL DEFAULT 'pendente',
    criado_em DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS curso (
    id {{PK}},
    nome VARCHAR(80) NOT NULL UNIQUE,
    ativo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS disciplina (
    id {{PK}},
    id_curso INTEGER NOT NULL,
    nome VARCHAR(80) NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (id_curso) REFERENCES curso (id)
);

CREATE TABLE IF NOT EXISTS usuario_disciplina (
    id_usuario INTEGER NOT NULL,
    id_disciplina INTEGER NOT NULL,
    PRIMARY KEY (id_usuario, id_disciplina),
    FOREIGN KEY (id_usuario) REFERENCES usuario (id) ON DELETE CASCADE,
    FOREIGN KEY (id_disciplina) REFERENCES disciplina (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS andar (
    id {{PK}},
    nome VARCHAR(50) NOT NULL UNIQUE,
    ordem INTEGER NOT NULL DEFAULT 0,
    cor VARCHAR(10) NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS laboratorio (
    id {{PK}},
    id_andar INTEGER NOT NULL,
    nome VARCHAR(50) NOT NULL UNIQUE,
    capacidade INTEGER NOT NULL,
    computadores INTEGER NOT NULL DEFAULT 0,
    projecao VARCHAR(10) NOT NULL DEFAULT 'nenhum',
    disposicao VARCHAR(10) NOT NULL DEFAULT 'fileiras',
    por_fileira INTEGER NOT NULL DEFAULT 8,
    planta VARCHAR(400) NOT NULL DEFAULT '',
    lugares_estimados INTEGER NOT NULL DEFAULT 0,
    descricao VARCHAR(400) NOT NULL DEFAULT '',
    manutencao VARCHAR(200) NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1,
    extras VARCHAR(600) NOT NULL DEFAULT '',
    lousa VARCHAR(10) NOT NULL DEFAULT '',
    tipo VARCHAR(60) NOT NULL DEFAULT '',
    localizacao VARCHAR(120) NOT NULL DEFAULT '',
    responsavel VARCHAR(80) NOT NULL DEFAULT '',
    restricoes VARCHAR(300) NOT NULL DEFAULT '',
    foto INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (id_andar) REFERENCES andar (id)
);

CREATE TABLE IF NOT EXISTS software (
    id {{PK}},
    nome VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS equipamento (
    id {{PK}},
    nome VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS laboratorio_software (
    id_laboratorio INTEGER NOT NULL,
    id_software INTEGER NOT NULL,
    PRIMARY KEY (id_laboratorio, id_software),
    FOREIGN KEY (id_laboratorio) REFERENCES laboratorio (id) ON DELETE CASCADE,
    FOREIGN KEY (id_software) REFERENCES software (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS laboratorio_equipamento (
    id_laboratorio INTEGER NOT NULL,
    id_equipamento INTEGER NOT NULL,
    quantidade INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (id_laboratorio, id_equipamento),
    FOREIGN KEY (id_laboratorio) REFERENCES laboratorio (id) ON DELETE CASCADE,
    FOREIGN KEY (id_equipamento) REFERENCES equipamento (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS laboratorio_curso (
    id_laboratorio INTEGER NOT NULL,
    id_curso INTEGER NOT NULL,
    PRIMARY KEY (id_laboratorio, id_curso),
    FOREIGN KEY (id_laboratorio) REFERENCES laboratorio (id) ON DELETE CASCADE,
    FOREIGN KEY (id_curso) REFERENCES curso (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS laboratorio_foto (
    id_laboratorio INTEGER NOT NULL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL,
    dados MEDIUMTEXT NOT NULL,
    FOREIGN KEY (id_laboratorio) REFERENCES laboratorio (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS semestre (
    id {{PK}},
    nome VARCHAR(40) NOT NULL UNIQUE,
    inicio DATE NOT NULL,
    fim DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS periodo (
    id {{PK}},
    codigo VARCHAR(8) NOT NULL UNIQUE,
    inicio CHAR(5) NOT NULL,
    fim CHAR(5) NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    dias VARCHAR(13) NOT NULL DEFAULT '1,2,3,4,5,6'
);

CREATE TABLE IF NOT EXISTS bloqueio (
    id {{PK}},
    inicio DATE NOT NULL,
    fim DATE NOT NULL,
    motivo VARCHAR(100) NOT NULL
);

-- "ocupa" vale 1 enquanto a reserva segura o horário (pendente ou aprovada) e
-- NULL depois. A chave única abaixo é o que impede duas reservas no mesmo horário.
CREATE TABLE IF NOT EXISTS reserva (
    id {{PK}},
    serie CHAR(16) NOT NULL,
    id_usuario INTEGER NOT NULL,
    id_laboratorio INTEGER NOT NULL,
    id_periodo INTEGER NOT NULL,
    data DATE NOT NULL,
    id_disciplina INTEGER NULL,
    observacao VARCHAR(160) NOT NULL DEFAULT '',
    status VARCHAR(10) NOT NULL,
    ocupa INTEGER NULL,
    motivo VARCHAR(200) NOT NULL DEFAULT '',
    criado_em DATETIME NOT NULL,
    UNIQUE (id_laboratorio, data, id_periodo, ocupa),
    FOREIGN KEY (id_usuario) REFERENCES usuario (id),
    FOREIGN KEY (id_laboratorio) REFERENCES laboratorio (id),
    FOREIGN KEY (id_periodo) REFERENCES periodo (id),
    FOREIGN KEY (id_disciplina) REFERENCES disciplina (id)
);

CREATE TABLE IF NOT EXISTS notificacao (
    id {{PK}},
    id_usuario INTEGER NOT NULL,
    texto VARCHAR(300) NOT NULL,
    link VARCHAR(100) NOT NULL DEFAULT '',
    lida INTEGER NOT NULL DEFAULT 0,
    criado_em DATETIME NOT NULL,
    FOREIGN KEY (id_usuario) REFERENCES usuario (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS log (
    id {{PK}},
    id_usuario INTEGER NULL,
    acao VARCHAR(30) NOT NULL,
    alvo VARCHAR(30) NOT NULL,
    detalhe VARCHAR(200) NOT NULL DEFAULT '',
    criado_em DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS config (
    chave VARCHAR(40) PRIMARY KEY,
    valor VARCHAR(300) NOT NULL
);

CREATE TABLE IF NOT EXISTS tentativa_login (
    chave VARCHAR(190) NOT NULL,
    quando INTEGER NOT NULL
);

-- Link de criar ou redefinir a senha: um por pessoa, de uso único. Guarda só o hash.
CREATE TABLE IF NOT EXISTS link_senha (
    id_usuario INTEGER NOT NULL PRIMARY KEY,
    hash CHAR(64) NOT NULL UNIQUE,
    criado INTEGER NOT NULL,
    expira INTEGER NOT NULL,
    FOREIGN KEY (id_usuario) REFERENCES usuario (id) ON DELETE CASCADE
);
