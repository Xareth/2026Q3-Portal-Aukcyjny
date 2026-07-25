'use client';

/**
 * Opis: Zależne pola słownikowe Marka → Model. Model filtrowany wg wybranej marki.
 * Umożliwia dodanie brakującej marki/modelu bezpośrednio w rozwijanej liście („+ dodaj").
 */
import React, { useState } from 'react';
import useSWR from 'swr';
import { Form, Select, Input, Button, Divider, Space, App, Col } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

interface Make {
  id: string;
  name: string;
  models: { id: string; name: string }[];
}

export default function MakeModelFields() {
  const { message } = App.useApp();
  const form = Form.useFormInstance();
  const { data: makes, mutate } = useSWR<Make[]>('/car-makes', fetcher);
  const marka: string | undefined = Form.useWatch('marka', form);

  const [newMake, setNewMake] = useState('');
  const [newModel, setNewModel] = useState('');
  const [busy, setBusy] = useState(false);

  const makeList = makes || [];
  const selectedMake = makeList.find((m) => m.name === marka);

  // Opcje marki — dołącz aktualną wartość, gdyby nie było jej w słowniku (edycja starych ogłoszeń)
  const makeOptions = makeList.map((m) => ({ value: m.name, label: m.name }));
  if (marka && !selectedMake) makeOptions.unshift({ value: marka, label: marka });

  const modelValue: string | undefined = form.getFieldValue('model');
  const modelOptions = (selectedMake?.models || []).map((m) => ({ value: m.name, label: m.name }));
  if (modelValue && !modelOptions.some((o) => o.value === modelValue)) {
    modelOptions.unshift({ value: modelValue, label: modelValue });
  }

  const addMake = async () => {
    const name = newMake.trim();
    if (!name) return;
    setBusy(true);
    try {
      await api.post('/car-makes', { name });
      await mutate();
      form.setFieldsValue({ marka: name, model: undefined });
      setNewMake('');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const addModel = async () => {
    const name = newModel.trim();
    if (!name || !selectedMake) return;
    setBusy(true);
    try {
      await api.post('/car-models', { makeId: selectedMake.id, name });
      await mutate();
      form.setFieldValue('model', name);
      setNewModel('');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const col = { xs: 24, sm: 12, lg: 8, xl: 6, xxl: 4 };

  return (
    <>
      <Col {...col}>
      <Form.Item name="marka" label="Marka" rules={[{ required: true, message: 'Marka jest wymagana' }]}>
        <Select
          showSearch
          placeholder="Wybierz markę"
          optionFilterProp="label"
          options={makeOptions}
          onChange={() => form.setFieldValue('model', undefined)}
          popupRender={(menu) => (
            <>
              {menu}
              <Divider style={{ margin: '8px 0' }} />
              <Space style={{ padding: '0 8px 4px' }}>
                <Input
                  size="small"
                  placeholder="Nowa marka"
                  value={newMake}
                  onChange={(e) => setNewMake(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onPressEnter={addMake}
                />
                <Button type="text" size="small" icon={<PlusOutlined />} loading={busy} onClick={addMake}>
                  Dodaj
                </Button>
              </Space>
            </>
          )}
        />
      </Form.Item>
      </Col>

      <Col {...col}>
      <Form.Item name="model" label="Model" rules={[{ required: true, message: 'Model jest wymagany' }]}>
        <Select
          showSearch
          placeholder={marka ? 'Wybierz model' : 'Najpierw wybierz markę'}
          disabled={!marka}
          optionFilterProp="label"
          options={modelOptions}
          popupRender={(menu) => (
            <>
              {menu}
              {selectedMake && (
                <>
                  <Divider style={{ margin: '8px 0' }} />
                  <Space style={{ padding: '0 8px 4px' }}>
                    <Input
                      size="small"
                      placeholder="Nowy model"
                      value={newModel}
                      onChange={(e) => setNewModel(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      onPressEnter={addModel}
                    />
                    <Button type="text" size="small" icon={<PlusOutlined />} loading={busy} onClick={addModel}>
                      Dodaj
                    </Button>
                  </Space>
                </>
              )}
            </>
          )}
        />
      </Form.Item>
      </Col>
    </>
  );
}
