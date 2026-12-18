import { Module } from '@nestjs/common';
import { CustomersController, AdminCustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

@Module({
  controllers: [CustomersController, AdminCustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
