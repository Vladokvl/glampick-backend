import { Injectable } from '@nestjs/common';
export type newUser = {
  email: string;
  passwordHash: string;
  name: string;
};

@Injectable()
export class AppService {
  getHello(): string {
    return '<h1>Helloworld</h1>';
  }
}
