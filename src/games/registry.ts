import { checkersModule } from './checkers';
import { flightModule } from './flight';
import type { GameModule } from '@/core/game/types';
import { gomokuModule } from './gomoku';
import { guandanModule } from './guandan';
import { mahjongModule } from './mahjong';
import { unoModule } from './uno';

class GameRegistryImpl {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private modules = new Map<string, GameModule<any, any, any, any, any>>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register(module: GameModule<any, any, any, any, any>): void {
    this.modules.set(module.id, module);
  }

  unregister(gameId: string): void {
    this.modules.delete(gameId);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(gameId: string): GameModule<any, any, any, any, any> | undefined {
    return this.modules.get(gameId);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  list(): Array<GameModule<any, any, any, any, any>> {
    return Array.from(this.modules.values());
  }
}

export const gameRegistry = new GameRegistryImpl();
gameRegistry.register(guandanModule);
gameRegistry.register(flightModule);
gameRegistry.register(gomokuModule);
gameRegistry.register(checkersModule);
gameRegistry.register(unoModule);
gameRegistry.register(mahjongModule);
