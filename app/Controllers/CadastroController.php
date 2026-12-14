<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Registro;

/**
 * Listar, criar, editar e apagar os cadastros simples.
 * Cada subclasse descreve sua tabela.
 */
abstract class CadastroController
{
    public const RECURSOS = [
        'andares' => AndarController::class,
        'cursos' => CursoController::class,
        'disciplinas' => DisciplinaController::class,
        'softwares' => SoftwareController::class,
        'equipamentos' => EquipamentoController::class,
        'periodos' => PeriodoController::class,
        'bloqueios' => BloqueioController::class,
        'semestres' => SemestreController::class,
    ];

    protected string $tabela;
    protected string $ordem = 'nome';
    protected string $rotulo;
    protected ?string $unico = 'nome';

    public function listar(): array
    {
        return Database::linhas("SELECT * FROM {$this->tabela} ORDER BY {$this->ordem}");
    }

    public function criar(Pedido $p): array
    {
        $dados = $this->validar($p);
        $this->conferirDuplicado($dados, 0);
        $this->antesDeSalvar($p, $dados);
        $id = Database::inserir($this->tabela, $dados);
        Registro::log($p->usuario['id'], 'criou', $this->rotulo, (string) reset($dados));
        return ['id' => $id, '_criado' => true] + $dados;
    }

    public function editar(Pedido $p, int $id): array
    {
        $this->existente($id);
        $dados = $this->validar($p);
        $this->conferirDuplicado($dados, $id);
        $this->antesDeSalvar($p, $dados, $id);
        Database::atualizar($this->tabela, $id, $dados);
        Registro::log($p->usuario['id'], 'editou', $this->rotulo, (string) reset($dados));
        return ['id' => $id] + $dados;
    }

    public function apagar(Pedido $p, int $id): array
    {
        $item = $this->existente($id);
        $resultado = $this->remover($id);
        $nome = $item['nome'] ?? $item['codigo'] ?? $item['motivo'] ?? $id;
        Registro::log($p->usuario['id'], 'apagou', $this->rotulo, (string) $nome);
        return $resultado;
    }

    abstract protected function validar(Pedido $p): array;

    protected function antesDeSalvar(Pedido $p, array $dados, int $id = 0): void
    {
    }

    protected function remover(int $id): array
    {
        Database::executar("DELETE FROM {$this->tabela} WHERE id = ?", [$id]);
        return ['ok' => true];
    }

    private function existente(int $id): array
    {
        return Database::linha("SELECT * FROM {$this->tabela} WHERE id = ?", [$id])
            ?? throw new Erro(404, 'Registro não encontrado.');
    }

    private function conferirDuplicado(array $dados, int $id): void
    {
        $c = $this->unico;
        if ($c && Database::valor("SELECT id FROM {$this->tabela} WHERE $c = ? AND id <> ?", [$dados[$c], $id])) {
            throw new Erro(409, "Já existe um registro com esse $c.");
        }
    }
}
